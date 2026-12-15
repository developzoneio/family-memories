# Backs up the database and original photos to the external drive (SPEC-003 FR-314, SPEC-005 FR-515).
param(
    # The backup folder on the external drive, as the runbook sets it up in Step 4. Without it, the folder
    # family-memories on the one drive labelled FM-BACKUP is used.
    [string]$Destination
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

function Backup-Database([string]$Folder, [string]$name, [string]$PhotoFolder) {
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
        $photoBackup = Join-Path $Folder 'photos'
        Copy-Originals (Join-Path $PhotoFolder 'originals') $photoBackup
        Move-DeletedOriginals (Join-Path $PhotoFolder 'originals') $photoBackup $name.Substring(16, 8)

        # A photo deleted after the database snapshot must still have a copy on the drive.
        $photos = Invoke-Compose exec -T db pg_restore --data-only --table=photos --file=- $inContainer
        Assert-PhotoCopies $photos $photoBackup
        [IO.File]::Move($partial, $file)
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

function Initialize-OriginalMonth([string]$Root, [IO.FileInfo]$Photo) {
    $year = Join-Path $Root $Photo.Directory.Parent.Name
    New-BackupDirectory $year
    New-BackupDirectory (Join-Path $year $Photo.Directory.Name)
}

function Copy-Originals([string]$Source, [string]$PhotoBackup) {
    New-BackupDirectory $PhotoBackup
    $current = Join-Path $PhotoBackup 'originals'
    New-BackupDirectory $current
    $stage = Join-Path $PhotoBackup ('.copy-' + [guid]::NewGuid().ToString('N'))
    $groups = Get-Originals $Source | Where-Object {
        Initialize-OriginalMonth $current $_
        -not (Test-Path -LiteralPath (Join-Path $current (Get-OriginalRelativePath $_)))
    } | Group-Object DirectoryName
    try {
        foreach ($group in $groups) {
            [IO.Directory]::CreateDirectory($stage) | Out-Null
            for ($start = 0; $start -lt $group.Count; $start += 100) {
                $batch = @($group.Group | Select-Object -Skip $start -First 100)
                $names = @($batch | ForEach-Object Name)
                & robocopy.exe $group.Name $stage @names /R:2 /W:1 /XJ /NJH /NJS /NFL /NDL /NP | Out-Null
                if ($LASTEXITCODE -ge 8) {
                    throw "Robocopy failed to copy originals (exit $LASTEXITCODE)."
                }
                foreach ($photo in $batch) {
                    $staged = Join-Path $stage $photo.Name
                    if (Test-Path -LiteralPath $staged -PathType Leaf) {
                        [IO.File]::Move($staged, (Join-Path $current (Get-OriginalRelativePath $photo)))
                    }
                }
            }
        }
    }
    finally {
        if (Test-Path -LiteralPath $stage -PathType Container) {
            Get-ChildItem -LiteralPath $stage -File -Force | Remove-Item -Force
            [IO.Directory]::Delete($stage)
        }
    }
}

function Move-DeletedOriginals([string]$Source, [string]$PhotoBackup, [string]$Day) {
    $deleted = Join-Path $PhotoBackup 'deleted'
    New-BackupDirectory $deleted
    $archive = Join-Path $deleted $Day
    foreach ($photo in Get-Originals (Join-Path $PhotoBackup 'originals')) {
        $relative = Get-OriginalRelativePath $photo
        if (Test-Path -LiteralPath (Join-Path $Source $relative) -PathType Leaf) { continue }
        New-BackupDirectory $archive
        Initialize-OriginalMonth $archive $photo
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
function Assert-PhotoCopies([string[]]$Dump, [string]$PhotoBackup) {
    $roots = @(Join-Path $PhotoBackup 'originals') + @(Get-ArchiveDays $PhotoBackup | ForEach-Object FullName)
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
        $date = [DateTimeOffset]::Parse($row[$columns.IndexOf('created_at')], [Globalization.CultureInfo]::InvariantCulture)
        $format = $row[$columns.IndexOf('original_format')]
        if ($format -eq 'jpeg') { $format = 'jpg' }
        if ($format -notin @('jpg', 'png', 'heic')) { throw 'The backup contains an unknown photo format.' }
        $relative = '{0}/{1}.{2}' -f $date.UtcDateTime.ToString('yyyy/MM', [Globalization.CultureInfo]::InvariantCulture), $id, $format
        $expectedBytes = [long]$row[$columns.IndexOf('original_bytes')]
        $found = $false
        foreach ($root in $roots) {
            $path = Join-Path $root $relative
            if ([IO.File]::Exists($path) -and ([IO.FileInfo]::new($path)).Length -eq $expectedBytes) {
                $found = $true
                break
            }
        }
        if (-not $found) { throw "The backup has no complete original for photo $id." }
    }
}

function Remove-OldBackup([string]$Folder) {
    $backups = @(Get-ChildItem -LiteralPath $Folder -File |
        Where-Object { $_.Name -match '^family-memories-\d{8}-\d{6}\.dump$' } |
        Sort-Object Name -Descending)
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
    $photoFolder = Get-PhotoFolder
    if ($null -eq (Get-PlainDirectory $photoFolder)) {
        throw 'The photo folder is unavailable.'
    }
    $name = 'family-memories-{0}.dump' -f (Get-Date -Format 'yyyyMMdd-HHmmss')
    $file = Backup-Database $Destination $name $photoFolder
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
