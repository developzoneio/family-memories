# Copies the last backup from the external drive to Google Drive, compares it, and removes what has expired there
# (SPEC-006 plan, section 4). It changes nothing on the external drive except its own lock file. It can be stopped and
# run again at any time, and continues with what is missing.
#
# With -Setup, it signs in to Google and makes the backup folder (runbook Step 14). Run again, it renews the sign-in and
# keeps the same folder.
param(
    # The backup folder on the external drive, the same as -Destination of backup.ps1
    [Parameter(Mandatory, ParameterSetName = 'Copy')]
    [string]$Source,

    [Parameter(Mandatory, ParameterSetName = 'Setup')]
    [switch]$Setup
)

. (Join-Path $PSScriptRoot 'common.ps1')

$Rclone = Join-Path $PSScriptRoot 'rclone\rclone.exe'
# Its remote 'google' starts in the backup folder, so no path here can name another place
$AccessFile = Join-Path $SecretsFolder 'rclone.conf'
# The settings file that rclone uses: the access, or during the setup a new one that replaces it only at the end
$script:Config = $AccessFile
$PingName = 'ping-cloud'
$MarkerName = 'family-memories-backup'
$MinimumFree = 100GB
$ProblemsShown = 50

# The names that the backup writes, as rclone filters and as regular expressions. Nothing else is copied or removed.
$PhotoFilter = '/[0-9][0-9][0-9][0-9]/{{(0[1-9]|1[0-2])}}/' +
    '{{[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|png|heic)}}'
$DumpFilter = '/{{family-memories-[0-9]{8}-[0-9]{6}\.dump}}'
$PhotoName = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(?:jpg|png|heic)'
$DumpName = 'family-memories-[0-9]{8}-[0-9]{6}\.dump'
$PhotoPath = "^[0-9]{4}/(0[1-9]|1[0-2])/$PhotoName`$"

# ---- rclone ----

# Runs rclone and returns its output. Its messages can contain the account or the folder, so they are never shown: only
# the photos and dumps that they name, and a reason in our own words. With -AllowMissing, a missing folder is empty.
# With -ShowSignInLink, the local link of Google's sign-in is shown as soon as rclone gives it, and nothing else.
function Invoke-Rclone([string[]]$Arguments, [switch]$AllowMissing, [switch]$ShowSignInLink) {
    $log = Join-Path ([IO.Path]::GetTempPath()) "fm-cloud-$([guid]::NewGuid().ToString('N')).log"
    $errors = @()
    try {
        # With 'Stop', Windows PowerShell would end the script at the first line on the error output
        $ErrorActionPreference = 'Continue'
        $global:LASTEXITCODE = -1
        if ($ShowSignInLink) {
            # rclone waits for the browser meanwhile; without one, the link is the only way to sign in
            $output = $null
            $errors = @(& $Rclone @Arguments --config $script:Config 2>&1 | ForEach-Object {
                    $link = [regex]::Match("$_", 'http://127\.0\.0\.1:[0-9]+/auth\?state=[A-Za-z0-9_-]+').Value
                    if ($link -ne '') { Write-Host "If no browser opens, open this link in a browser here: $link" }
                    if ($_ -is [Management.Automation.ErrorRecord]) { "$_" }
                })
        }
        else {
            $output = & $Rclone @Arguments --config $script:Config --log-file $log --log-level ERROR 2>$null
        }
        $code = $LASTEXITCODE
        $ErrorActionPreference = 'Stop'
        if ([IO.File]::Exists($log)) { $errors = [IO.File]::ReadAllLines($log) }
    }
    finally {
        [IO.File]::Delete($log)
    }
    if ($code -eq 0) { return $output }
    # 3: folder not found
    if ($code -eq 3 -and $AllowMissing) { return }

    $problems = [ordered]@{}
    foreach ($line in $errors) {
        $name = [regex]::Match($line, "$PhotoName|$DumpName").Value
        if ($name -eq '') { continue }
        if ($line -match 'immutable file modified') {
            $problems[$name] = 'the file on the external drive differs from the one in Google Drive, which was kept'
        }
        elseif (-not $problems.Contains($name)) {
            $problems[$name] = 'it could not be copied'
        }
    }
    Write-Problems $problems
    throw "rclone failed (exit $code)$(Get-Reason ($errors -join "`n")). See the runbook."
}

# Windows PowerShell puts the whole text in its error, and a list holds the IDs of the files (T6-302)
function ConvertFrom-RcloneJson([string[]]$Lines) {
    try {
        return ConvertFrom-Json ($Lines -join "`n")
    }
    catch {
        throw 'The answer of rclone could not be read. Run the copy again.'
    }
}

function Get-Reason([string]$Errors) {
    if ($Errors -match 'immutable file modified') { return ': a file differs, see above' }
    if ($Errors -match 'no such host|dial tcp|timeout|connection (was )?(reset|refused|aborted)|network is unreach') {
        return ': no connection to Google. Run the copy again, and it continues'
    }
    if ($Errors -match 'invalid_grant|invalid_client|unauthorized|Error 401|fetch token') {
        return ': Google refused the sign-in'
    }
    if ($Errors -match 'storageQuotaExceeded') { return ': Google Drive is full' }
    return ''
}

# ---- Messages ----

# By name of the file: photo IDs and dump names only
function Write-Problems([Collections.IDictionary]$Problems) {
    foreach ($name in @($Problems.Keys) | Select-Object -First $ProblemsShown) {
        Write-Warning "$(Get-DisplayName $name): $($Problems[$name])."
    }
    if ($Problems.Count -gt $ProblemsShown) { Write-Warning "And $($Problems.Count - $ProblemsShown) more." }
}

function Get-DisplayName([string]$Path) {
    $name = $Path.Split('/')[-1]
    if ($name -match "^$DumpName`$") { return $name }
    return "Photo $($name.Split('.')[0])"
}

# ---- The external drive ----

function Read-UploadLimit {
    $file = Join-Path $PSScriptRoot '.env'
    if (-not (Test-Path -LiteralPath $file)) { return '1M' }
    $line = [regex]::Match([IO.File]::ReadAllText($file), '(?m)^[ \t]*FM_CLOUD_UPLOAD_LIMIT[ \t]*=([^\r\n]*)')
    if (-not $line.Success) { return '1M' }
    $limit = $line.Groups[1].Value.Trim()
    # For rclone, 0 would mean no limit
    if ($limit -notmatch '^[0-9]+(\.[0-9]+)?M$' -or $limit -match '^[0.]+M$') {
        throw 'FM_CLOUD_UPLOAD_LIMIT in .env must be a number of MiB/s, for example 2M or 0.5M.'
    }
    return $limit
}

function Get-LastBackupText([string]$Folder) {
    $file = Join-Path $Folder 'last-backup.json'
    if (-not [IO.File]::Exists($file)) {
        throw "There is no last-backup.json in $Folder. Is it the backup folder? If so, run backup.ps1 first."
    }
    return [IO.File]::ReadAllText($file)
}

# What the last successful backup has: its dump, and the checksum of every file by its path in Google Drive
function Read-LastBackup([string]$Folder) {
    $text = Get-LastBackupText $Folder
    $files = New-Object 'Collections.Generic.Dictionary[string,string]' ([StringComparer]::OrdinalIgnoreCase)
    try {
        $content = ConvertFrom-Json $text
        $dump = $content.dump.name
        if ($dump -notmatch "^$DumpName`$") { throw 'wrong dump' }
        $files.Add($dump, $content.dump.sha256)
        foreach ($photo in $content.photos) {
            if ($photo.path -notmatch $PhotoPath) { throw 'wrong path' }
            $files.Add("photos/$($photo.path)", $photo.sha256)
        }
        foreach ($sha256 in $files.Values) { if ($sha256 -notmatch '^[0-9a-f]{64}$') { throw 'wrong checksum' } }
    }
    catch {
        throw "last-backup.json in $Folder cannot be read. Run backup.ps1 again."
    }
    return [pscustomobject]@{ Text = $text; Dump = $dump; Files = $files }
}

function Get-NewestDump([string]$Folder) {
    return Get-Backups $Folder | Select-Object -First 1 | ForEach-Object Name
}

function Assert-GoodBackup([string]$Folder, [object]$Last) {
    $newest = Get-NewestDump $Folder
    if ($newest -gt $Last.Dump) {
        throw "The newest backup, $newest, did not fully succeed. Correct what it reported, and run backup.ps1 again."
    }
    $file = Join-Path $Folder $Last.Dump
    if (-not [IO.File]::Exists($file)) { throw "The last backup, $($Last.Dump), is not on the external drive." }
    if ((Get-Checksum $file) -ne $Last.Files[$Last.Dump]) {
        throw "The last backup, $($Last.Dump), is damaged on the external drive. Run backup.ps1 again."
    }
}

# Current originals before deleted ones: a backup that runs meanwhile moves photos in this direction, so none is missed
function Get-PhotoRoots([string]$Folder) {
    $photos = Join-Path $Folder 'photos'
    $originals = Join-Path $photos 'originals'
    if ($null -eq (Get-PlainDirectory $photos) -or $null -eq (Get-PlainDirectory $originals)) {
        throw "The folder $originals is missing."
    }
    $originals
    Get-ArchiveDays $photos | ForEach-Object FullName
}

# Where the external drive can have a file of Google Drive, with the folders of Get-PhotoRoots
function Get-DrivePaths([string]$Folder, [string[]]$Roots, [string]$Path) {
    if ($Path -notlike 'photos/*') { return Join-Path $Folder $Path }
    $relative = $Path.Substring(7).Replace('/', '\')
    $Roots | ForEach-Object { Join-Path $_ $relative }
}

# ---- Google Drive ----

# The files of the backup, with the checksums that Google computed
function Get-CloudFiles {
    $json = (Invoke-Rclone -AllowMissing @(
            'lsjson', 'google:', '--recursive', '--files-only', '--hash', '--hash-type', 'sha256', '--no-modtime',
            '--no-mimetype', '--include', "/photos$PhotoFilter", '--include', $DumpFilter, '--include', "/$MarkerName"
        )) -join "`n"
    if ($json -eq '') { return }
    # Windows PowerShell returns the whole list as one object
    $files = ConvertFrom-RcloneJson $json
    foreach ($file in $files) {
        $sha256 = ''
        if ($file.PSObject.Properties['Hashes'] -and $file.Hashes.PSObject.Properties['sha256']) {
            $sha256 = $file.Hashes.sha256
        }
        [pscustomobject]@{ Path = $file.Path; Sha256 = $sha256; IsDump = $file.Path -match "^$DumpName`$" }
    }
}

# Runs rclone for exactly these files
function Invoke-RcloneForFiles([string[]]$Arguments, [string[]]$Paths) {
    # Without a name, rclone would take every file
    if ($Paths.Count -eq 0) { throw 'There are no files for rclone.' }
    $list = [IO.Path]::GetTempFileName()
    try {
        [IO.File]::WriteAllLines($list, $Paths)
        Invoke-Rclone ($Arguments + @('--files-from-raw', $list))
    }
    finally {
        [IO.File]::Delete($list)
    }
}

# Never replaces a file that is already there (FR-604)
function Copy-ToCloud([string]$From, [string]$To, [string[]]$Filters, [string]$Limit) {
    # A backslash before a quotation mark would change the meaning of both
    $null = Invoke-Rclone (@(
            'copy', $From.Replace('\', '/'), $To, '--immutable', '--no-update-modtime', '--bwlimit', "${Limit}:off"
        ) + $Filters)
}

function Copy-Backup([string]$Folder, [string[]]$Dumps, [string]$Limit) {
    Write-Host '==> Copy the photos'
    foreach ($root in Get-PhotoRoots $Folder) {
        Copy-ToCloud $root 'google:photos' @('--include', $PhotoFilter) $Limit
    }
    # After the photos, so a dump in Google Drive always has its photos
    Write-Host '==> Copy the database backups'
    $names = $Dumps | ForEach-Object { '--include', "/$_" }
    Copy-ToCloud $Folder 'google:' (@('--max-depth', '1') + $names) $Limit
}

# Every file of the last backup must be there with its checksum. Every other file that the external drive has is
# compared with it, each time: one uploaded by a copy that stopped before this step would otherwise never be (T6-302).
function Compare-Backup([string]$Folder, [object]$Last, [object[]]$Before, [object[]]$After) {
    $known = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    foreach ($file in $Before) { $null = $known.Add($file.Path) }
    $roots = @(Get-PhotoRoots $Folder)
    $toCheck = @()
    foreach ($file in $After) {
        if ($file.Path -eq $MarkerName) { continue }
        $paths = @()
        if (-not $Last.Files.ContainsKey($file.Path)) {
            $paths = @(Get-DrivePaths $Folder $roots $file.Path | Where-Object { [IO.File]::Exists($_) })
            # Expired on the drive: removed below, if nothing else is wrong
            if ($paths.Count -eq 0 -and $known.Contains($file.Path)) { continue }
        }
        $file | Add-Member -NotePropertyName DrivePaths -NotePropertyValue $paths
        $toCheck += $file
    }
    Add-MissingChecksums $toCheck

    $found = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    $problems = [ordered]@{}
    foreach ($file in $toCheck) {
        $null = $found.Add($file.Path)
        if ($Last.Files.ContainsKey($file.Path)) {
            if ($file.Sha256 -ne $Last.Files[$file.Path]) {
                $problems[$file.Path] = 'the file in Google Drive is not the one that was backed up. When the ' +
                    'external drive has a good copy, delete it in Google Drive and run the copy again'
            }
            continue
        }
        if (@($file.DrivePaths | Where-Object { (Get-Checksum $_) -eq $file.Sha256 }).Count -gt 0) { continue }
        if ($known.Contains($file.Path)) {
            # Uploaded by an earlier copy: either side may be the damaged one
            $problems[$file.Path] = 'the file in Google Drive differs from the one on the external drive, and both ' +
                'are kept. See the runbook before deleting either'
        }
        else {
            $problems[$file.Path] = 'the file in Google Drive differs from the external drive. Delete it in Google ' +
                'Drive and run the copy again'
        }
    }
    foreach ($path in $Last.Files.Keys) {
        if (-not $found.Contains($path)) { $problems[$path] = 'it is not in Google Drive' }
    }
    Assert-NoProblems $problems
}

# Google computes checksums itself, but does not promise one for every file
function Add-MissingChecksums([object[]]$Files) {
    $without = @($Files | Where-Object { $_.Sha256 -eq '' })
    if ($without.Count -eq 0) { return }
    $checksums = @{}
    $lines = Invoke-RcloneForFiles @('hashsum', 'sha256', 'google:', '--download') @($without | ForEach-Object Path)
    foreach ($line in $lines) {
        $sha256, $path = $line -split '  ', 2
        $checksums[$path] = $sha256
    }
    foreach ($file in $without) { $file.Sha256 = [string]$checksums[$file.Path] }
}

function Assert-NoProblems([Collections.IDictionary]$Problems) {
    if ($Problems.Count -eq 0) { return }
    Write-Problems $Problems
    throw "$($Problems.Count) file(s) need attention, see above. Nothing was removed from Google Drive."
}

# Removes only what the external drive no longer keeps, and only if that drive is proven to be the right one (DEC-605).
# Google keeps removed files in its trash for 30 days.
function Remove-Expired([string]$Folder, [object]$Last, [object[]]$Files) {
    $onDrive = New-Object 'Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    foreach ($root in Get-PhotoRoots $Folder) {
        foreach ($photo in Get-Originals $root) {
            $null = $onDrive.Add("photos/$((Get-OriginalRelativePath $photo).Replace('\', '/'))")
        }
    }
    foreach ($dump in Get-Backups $Folder) { $null = $onDrive.Add($dump.Name) }

    # Asked after reading the folders: a backup could have moved or erased files in the meantime
    if ((Get-LastBackupText $Folder) -cne $Last.Text -or (Get-NewestDump $Folder) -ne $Last.Dump) {
        Write-Host 'Nothing was removed from Google Drive, because a backup ran during the copy.'
        return
    }
    $problems = [ordered]@{}
    foreach ($path in $Last.Files.Keys) {
        if (-not $onDrive.Contains($path)) { $problems[$path] = 'it is no longer on the external drive' }
    }
    Assert-NoProblems $problems

    # Google Drive can have two files with the same name
    $dumps = @($Files | Where-Object IsDump | ForEach-Object Path | Sort-Object -Descending -Unique)
    $missing = @($dumps | Select-Object -First $CopiesToKeep | Where-Object { -not $onDrive.Contains($_) })
    if ($missing.Count -gt 0) {
        # Named, because a dump with a date in the future would stop the removal for good (runbook, Section 4)
        Write-Host ("Nothing was removed from Google Drive, because the external drive does not have $($missing[0]), " +
            "one of the newest $CopiesToKeep backups there. This is normal after a new drive.")
        return
    }
    $photos = @($Files | Where-Object { $_.Path -like 'photos/*' } | ForEach-Object Path)
    # The dumps first, so a dump in Google Drive always has its photos
    Remove-CloudFiles @($dumps | Select-Object -Skip $CopiesToKeep)
    Remove-CloudFiles @($photos | Where-Object { -not $onDrive.Contains($_) })
}

function Remove-CloudFiles([string[]]$Paths) {
    if ($Paths.Count -eq 0) { return }
    $null = Invoke-RcloneForFiles @('delete', 'google:', '--drive-use-trash=true', '--max-delete', $Paths.Count) $Paths
    Write-Host "Removed $($Paths.Count) expired file(s) from Google Drive."
}

function Assert-FreeSpace {
    $space = ConvertFrom-RcloneJson (Invoke-Rclone @('about', 'google:', '--json'))
    if (-not $space.PSObject.Properties['free']) {
        throw 'The copy is complete, but Google did not say how much space is free.'
    }
    if ($space.free -lt $MinimumFree) {
        throw 'The copy is complete, but Google Drive has less than 100 GB free. Make space before it is full.'
    }
}

# ---- Setup ----

# The answer, or with Enter the current value. Hidden answers are not shown while they are typed.
function Read-Answer([string]$Prompt, [string]$Current, [switch]$Hidden) {
    if ($Current -ne '') { $Prompt += ' (Enter keeps the current one)' }
    if ($Hidden) {
        $answer = (New-Object Net.NetworkCredential('', (Read-Host $Prompt -AsSecureString))).Password
    }
    else {
        $answer = Read-Host $Prompt
    }
    $answer = "$answer".Trim()
    if ($answer -eq '') { return $Current }
    return $answer
}

function Get-Setting([string]$Text, [string]$Name) {
    return [regex]::Match($Text, "(?m)^$Name = ([^\r\n]*)").Groups[1].Value.Trim()
}

function Read-SecretOrEmpty([string]$Name) {
    $path = Join-Path $SecretsFolder $Name
    if (-not [IO.File]::Exists($path)) { return '' }
    return [IO.File]::ReadAllText($path).Trim()
}

# With drive.file, the server sees only this folder and what it puts in it (DEC-602)
function New-BackupFolder {
    $name = "Family Memories backup $(Get-Date -Format 'yyyy-MM-dd HH.mm.ss')"
    $null = Invoke-Rclone @('mkdir', "google:$name")
    $folders = @(ConvertFrom-RcloneJson (Invoke-Rclone @('lsjson', 'google:', '--dirs-only')) |
            ForEach-Object { $_ } | Where-Object { $_.Name -eq $name })
    if ($folders.Count -ne 1) { throw "Google Drive has $($folders.Count) folders named $name, instead of one." }
    return $folders[0].ID
}

# Writes the secrets only when everything worked: a cancelled sign-in leaves the earlier state (R-602)
function Invoke-Setup {
    # init-secrets.ps1 refuses to run when this folder exists, and protects it (runbook C-05)
    if ($null -eq (Get-PlainDirectory $SecretsFolder)) {
        throw "$SecretsFolder is missing. Set up the server first: run init-secrets.ps1 (runbook Section 2)."
    }
    if (-not [IO.File]::Exists($Rclone)) { throw "$Rclone is missing. See the runbook, Step 14." }
    $old = ''
    if ([IO.File]::Exists($AccessFile)) { $old = [IO.File]::ReadAllText($AccessFile) }
    $folder = Get-Setting $old 'root_folder_id'
    if ($old -ne '' -and $folder -eq '') { throw "$AccessFile names no backup folder. See the runbook, Step 14." }

    $clientId = Read-Answer 'Google client ID' (Get-Setting $old 'client_id')
    $clientSecret = Read-Answer 'Google client secret (hidden)' (Get-Setting $old 'client_secret') -Hidden
    $ping = Read-Answer 'Ping address of the check "cloud" (hidden)' (Read-SecretOrEmpty $PingName) -Hidden
    if ($clientId -notmatch '^[0-9]+-[0-9a-z]+\.apps\.googleusercontent\.com$') {
        throw 'The client ID must end with .apps.googleusercontent.com.'
    }
    if ($clientSecret -notmatch '^\S+$') { throw 'The client secret is missing.' }
    $others = @((Read-SecretOrEmpty 'ping-backup'), (Read-SecretOrEmpty 'ping-site'))
    if ($ping -notmatch '^https://\S+$' -or $ping -in $others) {
        throw 'The ping address of "cloud" must start with https://, and differ from those of "backup" and "site".'
    }

    $script:Config = "$AccessFile.new"
    try {
        [IO.File]::Delete($script:Config)
        Write-Host "Google's sign-in opens in the browser. Sign in with the account of the backup, and allow access."
        $null = Invoke-Rclone -ShowSignInLink @(
            'config', 'create', 'google', 'drive', 'client_id', $clientId, 'client_secret', $clientSecret,
            'scope', 'drive.file')
        if (-not [IO.File]::Exists($script:Config)) { throw 'The sign-in did not finish. Nothing was changed.' }
        $new = $folder -eq ''
        if ($new) { $folder = New-BackupFolder }
        [IO.File]::AppendAllText($script:Config, "root_folder_id = $folder`n")
        if ($new) { $null = Invoke-Rclone @('touch', "google:$MarkerName") }
        if (@(Get-CloudFiles | Where-Object { $_.Path -eq $MarkerName }).Count -eq 0) {
            throw ("The marker $MarkerName is not in the backup folder of Google Drive, so nothing was changed. " +
                'Is the folder in the trash? See the runbook, Step 14.')
        }
        [IO.File]::WriteAllText((Join-Path $SecretsFolder $PingName), $ping)
        # Last: with this file, the server counts as set up
        [IO.File]::Copy($script:Config, $AccessFile, $true)
    }
    finally {
        [IO.File]::Delete($script:Config)
        $script:Config = $AccessFile
    }
    if ($new) {
        Write-Host "The copy to Google Drive is set up. The first copy: cloud-backup.ps1 -Source '<backup-folder>'"
    }
    else {
        Write-Host 'The sign-in is renewed, and the backup folder in Google Drive stays the same.'
    }
}

# ---- The copy ----

if ($Setup) {
    Invoke-Setup
    return
}
# Not an alert: a new server is released before its setup
if (-not [IO.File]::Exists($AccessFile)) {
    throw 'The copy to Google Drive is not set up. See the runbook, Step 14.'
}
$lock = $null
try {
    if (-not [IO.File]::Exists($Rclone)) { throw "$Rclone is missing. See the runbook, Step 14." }
    $limit = Read-UploadLimit
    $folder = Get-PlainDirectory $Source
    if ($null -eq $folder) { throw "The backup folder $Source is missing. Is the external drive connected?" }
    $folder = $folder.FullName
    try {
        # Not the lock of the backup, which must be able to run during a long copy
        $lock = [IO.File]::Open((Join-Path $folder '.cloud.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    }
    catch {
        throw "Could not lock $folder. Is another copy to Google Drive running?"
    }

    $last = Read-LastBackup $folder
    Assert-GoodBackup $folder $last
    # A backup that finishes during the copy is for the next one, because its photos may not be copied yet
    $dumps = @(Get-Backups $folder | ForEach-Object Name | Where-Object { $_ -le $last.Dump })

    $before = @(Get-CloudFiles)
    if (@($before | Where-Object { $_.Path -eq $MarkerName }).Count -eq 0) {
        throw ("The marker $MarkerName is not in the backup folder of Google Drive. Is the folder in the trash? " +
            'See the runbook, Step 14.')
    }
    Copy-Backup $folder $dumps $limit
    Write-Host '==> Compare'
    $after = @(Get-CloudFiles)
    Compare-Backup $folder $last $before $after
    Remove-Expired $folder $last $after
    Assert-FreeSpace
}
catch {
    Send-Ping $PingName -Failed
    throw
}
finally {
    if ($null -ne $lock) { $lock.Dispose() }
}

Send-Ping $PingName
Write-Host "Copied to Google Drive: $($last.Dump) and $($last.Files.Count - 1) photo(s)."
