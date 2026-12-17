# Backs up the database and original photos to the external drive (SPEC-003 FR-314, SPEC-005 FR-515).
param(
    # The backup folder on the external drive, as the runbook sets it up in Step 4. Without it, the folder
    # family-memories on the one drive labelled FM-BACKUP is used.
    [string]$Destination,

    # Confirms that every photo really was deleted on the site (runbook Section 4). Without it, a database without
    # photos stops the backup while the drive still has originals.
    [switch]$AllPhotosDeleted
)

. (Join-Path $PSScriptRoot 'common.ps1')

$DriveLabel = 'FM-BACKUP'
$CopiesToKeep = 30

function Find-BackupFolder {
    $drives = @(Get-Volume | Where-Object { $_.FileSystemLabel -eq $DriveLabel -and $_.DriveLetter })
    if ($drives.Count -ne 1) {
        throw "Expected one unlocked drive labelled $DriveLabel, but found $($drives.Count)."
    }
    return "$($drives[0].DriveLetter):\family-memories"
}

function Backup-Database([string]$Folder, [string]$name, [string]$PhotoFolder, [switch]$AllPhotosDeleted) {
    $inContainer = "/tmp/$name"
    $file = Join-Path $Folder $name
    $partial = "$file.partial"

    try {
        Invoke-Compose exec -T db pg_dump --username family_memories_admin --format custom `
            --file $inContainer family_memories
        # Fails if the dump cannot be read
        Invoke-Compose exec -T db pg_restore --list $inContainer | Out-Null
        $expected = (Invoke-Compose exec -T db sha256sum $inContainer).Split(' ')[0]
        Invoke-Compose cp "db:$inContainer" $partial | Out-Null

        if ((Get-FileHash -LiteralPath $partial -Algorithm SHA256).Hash -ne $expected) {
            throw 'The copy on the drive differs from the backup.'
        }
        $source = Join-Path $PhotoFolder 'originals'
        $photoBackup = Join-Path $Folder 'photos'
        $photos = @(Read-DumpedPhotos (
            Invoke-Compose exec -T db pg_restore --data-only --table=photos --file=- $inContainer))
        # An empty list does not prove that all were deleted: a replaced server is empty before its restore
        if ($photos.Count -eq 0 -and -not $AllPhotosDeleted -and
            @(Get-Originals (Join-Path $photoBackup 'originals') | Select-Object -First 1).Count -gt 0) {
            throw ('The database lists no photos, but the drive has originals. Nothing was moved or erased, and this ' +
                'backup was not kept. See the runbook, Section 4.')
        }
        $damaged = @(Copy-Originals $photos $source $photoBackup)
        $problems = @($damaged) + @(Find-Problems $photos $damaged $source $photoBackup)

        # The dump is good, so a problem with a photo must not cost the backup of the database
        [IO.File]::Move($partial, $file)
        if ($problems.Count -gt 0) {
            Write-Problems $problems $photoBackup
            throw ("$($problems.Count) photo(s) need attention, see above. The database was backed up, and nothing " +
                'was moved or erased on the drive. See the runbook, Section 4.')
        }
        Move-DeletedOriginals $photos $source $photoBackup $name.Substring(16, 8)
    }
    finally {
        Remove-Item -LiteralPath $partial -ErrorAction SilentlyContinue
        # Cleaning up must not hide the result of the backup
        try {
            Invoke-Compose exec -T db rm -f $inContainer
        }
        catch {
            Write-Warning "Could not delete $inContainer in the database container."
        }
    }
    return $file
}

function Get-PlainDirectory([string]$Path) {
    if (Test-Path -LiteralPath $Path) {
        $item = Get-Item -LiteralPath $Path -Force
        if (-not $item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw 'A photo backup directory is not an ordinary folder.'
        }
        return $item
    }
}

function New-BackupDirectory([string]$Path) {
    $directory = Get-PlainDirectory $Path
    if ($null -eq $directory) {
        [IO.Directory]::CreateDirectory($Path) | Out-Null
    }
}

# Only the yyyy/MM/<id>.<ext> paths written by the application are managed by the backup.
function Get-Originals([string]$Root) {
    if ($null -eq (Get-PlainDirectory $Root)) { return }
    foreach ($year in Get-ChildItem -LiteralPath $Root -Directory -Force) {
        if ($year.Name -notmatch '^\d{4}$') { continue }
        $null = Get-PlainDirectory $year.FullName
        foreach ($month in Get-ChildItem -LiteralPath $year.FullName -Directory -Force) {
            if ($month.Name -notmatch '^(0[1-9]|1[0-2])$') { continue }
            $null = Get-PlainDirectory $month.FullName
            foreach ($photo in Get-ChildItem -LiteralPath $month.FullName -File -Force) {
                if ($photo.Name -match '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|heic)$') {
                    if ($photo.Attributes -band [IO.FileAttributes]::ReparsePoint) {
                        throw 'An original photo is a filesystem link.'
                    }
                    $photo
                }
            }
        }
    }
}

function Get-OriginalRelativePath([IO.FileInfo]$Photo) {
    return Join-Path $Photo.Directory.Parent.Name (Join-Path $Photo.Directory.Name $Photo.Name)
}

function Initialize-OriginalMonth([string]$Root, [string]$Relative) {
    $month = Split-Path -Parent (Join-Path $Root $Relative)
    New-BackupDirectory (Split-Path -Parent $month)
    New-BackupDirectory $month
}

# Where the drive can have a copy of a photo: the current originals, and those deleted on the site
function Get-CopyPaths([object]$Photo, [string]$PhotoBackup) {
    $roots = @(Join-Path $PhotoBackup 'originals') + @(Get-ArchiveDays $PhotoBackup | ForEach-Object FullName)
    $roots | ForEach-Object { Join-Path $_ $Photo.Relative } | Where-Object { [IO.File]::Exists($_) }
}

function Get-Checksum([string]$Path) {
    $stream = [IO.File]::OpenRead($Path)
    try {
        $sha256 = [Security.Cryptography.SHA256]::Create()
        try {
            return [BitConverter]::ToString($sha256.ComputeHash($stream)).Replace('-', '').ToLowerInvariant()
        }
        finally {
            $sha256.Dispose()
        }
    }
    finally {
        $stream.Dispose()
    }
}

# Compares one file with the database: Good, Different, Unreadable or Gone
function Get-FileState([string]$Path, [object]$Photo) {
    if (-not [IO.File]::Exists($Path)) { return 'Gone' }
    try {
        $checksum = Get-Checksum $Path
    }
    catch {
        # It can be deleted on the site in the meantime
        if ([IO.File]::Exists($Path)) { return 'Unreadable' }
        return 'Gone'
    }
    if ($checksum -eq $Photo.Sha256) { return 'Good' }
    return 'Different'
}

# Says where the drive has a good copy. A copy that does not match the database is never offered.
function Get-CopyAdvice([object]$Photo, [string]$PhotoBackup) {
    $states = @()
    foreach ($copy in Get-CopyPaths $Photo $PhotoBackup) {
        $state = Get-FileState $copy $Photo
        if ($state -eq 'Good') { return "a good copy is $copy" }
        $states += $state
    }
    if ($states.Count -eq 0) { return 'the drive has no copy' }
    if ($states -notcontains 'Different') { return 'the drive has a copy, but it cannot be read' }
    return 'the drive has a copy, but none matches the database'
}

# Its result does not say which side failed, so the files are checked afterwards
function Copy-ToStage([string]$Folder, [string]$Stage, [string[]]$Names) {
    & robocopy.exe $Folder $Stage @Names /R:2 /W:1 /XJ /NJH /NJS /NFL /NDL /NP | Out-Null
}

# Copies the originals of the dump that the drive does not have yet, and checks each one before it gets its final name.
# A photo uploaded after the dump waits for the next backup, because nothing could check it now.
# Returns the problems it found. A failure of the drive is an exception.
function Copy-Originals([object[]]$Photos, [string]$Source, [string]$PhotoBackup) {
    New-BackupDirectory $PhotoBackup
    $current = Join-Path $PhotoBackup 'originals'
    New-BackupDirectory $current
    $onServer = New-Object Collections.Generic.HashSet[string]
    foreach ($file in Get-Originals $Source) { $null = $onServer.Add((Get-OriginalRelativePath $file)) }
    $stage = Join-Path $PhotoBackup ('.copy-' + [guid]::NewGuid().ToString('N'))
    $groups = $Photos | Where-Object {
        $onServer.Contains($_.Relative) -and -not [IO.File]::Exists((Join-Path $current $_.Relative))
    } | Group-Object { Split-Path -Parent $_.Relative }
    try {
        foreach ($group in $groups) {
            [IO.Directory]::CreateDirectory($stage) | Out-Null
            $folder = Join-Path $Source $group.Name
            for ($start = 0; $start -lt $group.Count; $start += 100) {
                $batch = @($group.Group | Select-Object -Skip $start -First 100)
                Copy-ToStage $folder $stage @($batch | ForEach-Object { Split-Path -Leaf $_.Relative })
                foreach ($photo in $batch) {
                    $staged = Join-Path $stage (Split-Path -Leaf $photo.Relative)
                    if ((Get-FileState $staged $photo) -ne 'Good') {
                        $problem = Repair-StagedCopy $photo $folder $stage
                        if ($null -ne $problem) { $problem }
                        if (-not [IO.File]::Exists($staged)) { continue }
                    }
                    Initialize-OriginalMonth $current $photo.Relative
                    [IO.File]::Move($staged, (Join-Path $current $photo.Relative))
                }
            }
        }
    }
    finally {
        Remove-Stage $stage
    }
}

# Finds out which side is wrong by reading the server file, and copies a good one once more. Leaves a staged file only
# if it is good, and returns the problem, if there is one.
function Repair-StagedCopy([object]$Photo, [string]$Folder, [string]$Stage) {
    $name = Split-Path -Leaf $Photo.Relative
    $original = Join-Path $Folder $name
    $staged = Join-Path $Stage $name
    [IO.File]::Delete($staged)

    $state = Get-FileState $original $Photo
    # Find-Problems decides whether it was deleted or lost
    if ($state -eq 'Gone') { return }
    if ($state -ne 'Good') {
        $what = if ($state -eq 'Different') { 'is damaged' } else { 'cannot be read' }
        return New-Problem $Photo "the original on the server $what" -NeedsCopy
    }

    Copy-ToStage $Folder $Stage @($name)
    $result = $LASTEXITCODE
    $state = Get-FileState $staged $Photo
    if ($state -eq 'Good') { return }
    if ($state -eq 'Gone') {
        if (-not [IO.File]::Exists($original)) { return }
        throw "Could not copy originals to the drive (Robocopy exit $result)."
    }
    [IO.File]::Delete($staged)
    return New-Problem $Photo ('its copy was corrupted on the way to the drive, twice; the original ' +
        'on the server is good')
}

# Only files that this script has made. What cannot be deleted now is deleted by the next backup.
function Remove-Stage([string]$Stage) {
    try {
        if ($null -eq (Get-PlainDirectory $Stage)) { return }
        Get-ChildItem -LiteralPath $Stage -File -Force | Remove-Item -Force
        [IO.Directory]::Delete($Stage)
    }
    catch {
        Write-Warning "Could not delete the temporary folder $Stage."
    }
}

# Interrupted runs leave these behind. The lock ensures that no other backup is using them.
function Remove-Leftovers([string]$Folder) {
    $partials = Get-ChildItem -LiteralPath $Folder -File -Force |
        Where-Object { $_.Name -match '^family-memories-\d{8}-\d{6}\.dump\.partial$' }
    foreach ($partial in $partials) {
        try {
            [IO.File]::Delete($partial.FullName)
        }
        catch {
            Write-Warning "Could not delete the temporary file $($partial.FullName)."
        }
    }
    $photoBackup = Join-Path $Folder 'photos'
    if ($null -eq (Get-PlainDirectory $photoBackup)) { return }
    $stages = Get-ChildItem -LiteralPath $photoBackup -Directory -Force |
        Where-Object { $_.Name -match '^\.copy-[0-9a-f]{32}$' }
    foreach ($stage in $stages) { Remove-Stage $stage.FullName }
}

# With -NeedsCopy, the message also says whether the drive has a good copy.
function New-Problem([object]$Photo, [string]$Text, [switch]$NeedsCopy) {
    return [pscustomobject]@{ Id = $Photo.Id; Text = $Text; Photo = $Photo; NeedsCopy = [bool]$NeedsCopy }
}

# Only a photo that the database no longer lists was deleted. A missing file alone proves nothing.
function Move-DeletedOriginals([object[]]$Photos, [string]$Source, [string]$PhotoBackup, [string]$Day) {
    $listed = New-Object Collections.Generic.HashSet[string]
    foreach ($photo in $Photos) { $null = $listed.Add($photo.Relative) }
    $deleted = Join-Path $PhotoBackup 'deleted'
    New-BackupDirectory $deleted
    $archive = Join-Path $deleted $Day
    foreach ($photo in Get-Originals (Join-Path $PhotoBackup 'originals')) {
        $relative = Get-OriginalRelativePath $photo
        if ($listed.Contains($relative) -or [IO.File]::Exists((Join-Path $Source $relative))) { continue }
        New-BackupDirectory $archive
        Initialize-OriginalMonth $archive $relative
        $destination = Join-Path $archive $relative
        if ([IO.File]::Exists($destination)) {
            if ((Get-FileHash -LiteralPath $photo.FullName).Hash -ne (Get-FileHash -LiteralPath $destination).Hash) {
                throw 'A deleted original differs from its archived copy.'
            }
            [IO.File]::Delete($photo.FullName)
        }
        else {
            [IO.File]::Move($photo.FullName, $destination)
        }
    }
}

function Get-ArchiveDays([string]$PhotoBackup) {
    $deleted = Join-Path $PhotoBackup 'deleted'
    if ($null -eq (Get-PlainDirectory $deleted)) { return }
    Get-ChildItem -LiteralPath $deleted -Directory -Force | Where-Object {
        $_.Name -match '^\d{8}$' -and $null -ne (Get-PlainDirectory $_.FullName)
    }
}

# pg_restore emits the photos table in COPY format, with its column names. An older dump has no photos table.
function Read-DumpedPhotos([string[]]$Dump) {
    $columns = @()
    foreach ($line in $Dump) {
        if ($line -match '^COPY public\.photos \((.+)\) FROM stdin;$') {
            $columns = $Matches[1] -split ', '
            continue
        }
        if ($columns.Count -eq 0) { continue }
        if ($line -eq '\.') { return }
        $row = $line -split "`t"
        $id = [guid]$row[$columns.IndexOf('id')]
        $date = [DateTimeOffset]::Parse(
            $row[$columns.IndexOf('created_at')], [Globalization.CultureInfo]::InvariantCulture)
        $format = $row[$columns.IndexOf('original_format')]
        if ($format -eq 'jpeg') { $format = 'jpg' }
        if ($format -notin @('jpg', 'png', 'heic')) { throw 'The backup contains an unknown photo format.' }
        # Bytes are written as \x and hexadecimal digits, and COPY doubles the backslash
        $sha256 = $row[$columns.IndexOf('original_sha256')] -replace '^\\+x', ''
        if ($sha256 -notmatch '^[0-9a-f]{64}$') { throw "The backup contains no checksum for photo $id." }
        $month = $date.UtcDateTime.ToString('yyyy\\MM', [Globalization.CultureInfo]::InvariantCulture)
        [pscustomobject]@{
            Id       = $id
            Relative = "$month\$id.$format"
            Bytes    = [long]$row[$columns.IndexOf('original_bytes')]
            Sha256   = $sha256
        }
    }
}

# Compares the photos of the dump with the server and the drive, after copying. Damaged and unreadable photos are
# already reported.
function Find-Problems([object[]]$Photos, [object[]]$Damaged, [string]$Source, [string]$PhotoBackup) {
    $current = Join-Path $PhotoBackup 'originals'
    $known = @($Damaged | ForEach-Object { $_.Id })
    $missing = @($Photos | Where-Object { -not [IO.File]::Exists((Join-Path $Source $_.Relative)) })

    # Asked after looking for the files, because the site deletes the row of a photo before its file
    $alive = New-Object Collections.Generic.HashSet[guid]
    if ($missing.Count -gt 0) {
        $rows = Invoke-Compose exec -T db psql --username family_memories_admin --no-align --tuples-only `
            --set ON_ERROR_STOP=1 --command 'SELECT id FROM photos' family_memories
        foreach ($row in $rows) { $null = $alive.Add([guid]$row) }
    }
    $gone = New-Object Collections.Generic.HashSet[guid]
    foreach ($photo in $missing) {
        $null = $gone.Add($photo.Id)
        if ($alive.Contains($photo.Id)) {
            New-Problem $photo 'the original is missing on the server' -NeedsCopy
        }
        elseif (@(Get-CopyPaths $photo $PhotoBackup).Count -eq 0) {
            Write-Warning "Photo $($photo.Id) was deleted during the backup, before it was ever copied."
        }
    }

    foreach ($photo in $Photos) {
        if ($gone.Contains($photo.Id) -or $known -contains $photo.Id) { continue }
        $copy = [IO.FileInfo]::new((Join-Path $current $photo.Relative))
        if (-not $copy.Exists) {
            New-Problem $photo 'the original was not copied'
        }
        elseif ($copy.Length -ne $photo.Bytes) {
            New-Problem $photo "its copy on the drive has the wrong size: $($copy.FullName)"
        }
    }
}

# Photo IDs only. A wrong photo folder makes every photo a problem, so the list is cut off, and copies are read only for
# the photos it names.
function Write-Problems([object[]]$Problems, [string]$PhotoBackup) {
    $shown = 50
    foreach ($problem in $Problems | Select-Object -First $shown) {
        $advice = if ($problem.NeedsCopy) { "; $(Get-CopyAdvice $problem.Photo $PhotoBackup)" } else { '' }
        Write-Warning "Photo $($problem.Id): $($problem.Text)$advice."
    }
    if ($Problems.Count -gt $shown) {
        Write-Warning "And $($Problems.Count - $shown) more. Is FM_PHOTO_FOLDER the right folder?"
    }
}

# Newest first
function Get-Backups([string]$Folder) {
    Get-ChildItem -LiteralPath $Folder -File |
        Where-Object { $_.Name -match '^family-memories-\d{8}-\d{6}\.dump$' } |
        Sort-Object Name -Descending
}

# The names decide what is erased, so a wrong clock would erase the new backup or copies that are still needed
function Assert-NewestBackup([string]$Folder, [string]$Name) {
    $newest = Get-Backups $Folder | Select-Object -First 1
    if ($null -ne $newest -and $newest.Name -ge $Name) {
        throw ("The clock of this computer is wrong, or was wrong before: the drive already has $($newest.Name), and " +
            "this backup would be $Name. Nothing was backed up, moved or erased. See the runbook, Section 4.")
    }
}

function Remove-OldBackup([string]$Folder) {
    $backups = @(Get-Backups $Folder)
    $backups | Select-Object -Skip $CopiesToKeep | Remove-Item
    $oldest = $backups[[Math]::Min($CopiesToKeep, $backups.Count) - 1].Name.Substring(16, 8)
    foreach ($day in Get-ArchiveDays (Join-Path $Folder 'photos')) {
        if ($day.Name -ge $oldest) { continue }
        foreach ($photo in Get-Originals $day.FullName) {
            [IO.File]::Delete($photo.FullName)
            foreach ($directory in @($photo.Directory, $photo.Directory.Parent)) {
                if ([IO.Directory]::Exists($directory.FullName) -and
                    @(Get-ChildItem -LiteralPath $directory.FullName -Force).Count -eq 0) {
                    $directory.Delete()
                }
            }
        }
        if (@(Get-ChildItem -LiteralPath $day.FullName -Force).Count -eq 0) { $day.Delete() }
    }
}

$lock = $null
try {
    if ($Destination -eq '') {
        $Destination = Find-BackupFolder
    }
    New-BackupDirectory $Destination
    $lock = [IO.File]::Open((Join-Path $Destination '.backup.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    $name = 'family-memories-{0}.dump' -f (Get-Date -Format 'yyyyMMdd-HHmmss')
    Assert-NewestBackup $Destination $name
    Remove-Leftovers $Destination
    $photoFolder = Get-PhotoFolder
    if ($null -eq (Get-PlainDirectory $photoFolder)) {
        throw "The photo folder $photoFolder is unavailable."
    }
    $file = Backup-Database $Destination $name $photoFolder -AllPhotosDeleted:$AllPhotosDeleted
    Remove-OldBackup $Destination
}
catch {
    Send-Ping 'ping-backup' -Failed
    throw
}
finally {
    if ($null -ne $lock) { $lock.Dispose() }
}

Send-Ping 'ping-backup'
Write-Host "Backed up to $file."
