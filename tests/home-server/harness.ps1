# The tools of the cases. Loaded by run-tests.ps1, which sets $work, $bin, $rclone, $Scripts, $PostgresBin and $Only.
$script:results = @()
$script:failed = @()
# Set for each case: the photo folder, the backup folder, the folder in place of Google Drive, and the output and exit
# code of the last script
$script:photo = ''
$script:drive = ''
$script:cloud = ''
$script:out = ''
$script:code = 0

# ---- Setting up ----

# Copies the scripts, and replaces what would reach outside the test
function Copy-Scripts {
    foreach ($name in 'common.ps1', 'backup.ps1', 'release.ps1', 'cloud-backup.ps1') {
        $text = [IO.File]::ReadAllText((Join-Path $Scripts $name))
        if ($text -match '[^\x00-\x7F]') { throw "$name is not ASCII." }
        if ($name -eq 'common.ps1') {
            # Send-Ping is the last function of the file
            $text = [regex]::Replace($text, '(?s)# Tells Healthchecks\.io.*\z', '')
            $text += [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'fakes.ps1'))
        }
        if ($name -eq 'backup.ps1') {
            $text = $text.Replace('robocopy.exe', 'Invoke-TestRobocopy').Replace('FM-BACKUP', 'FM-TEST-NONE')
            if ($text -notmatch '& Invoke-TestRobocopy') { throw 'Robocopy was not replaced.' }
        }
        if ($name -eq 'cloud-backup.ps1') {
            $text = $text.Replace('& $Rclone ', '& Invoke-TestRclone ').Replace('Read-Host ', 'Read-TestAnswer ')
            if ($text -notmatch '& Invoke-TestRclone') { throw 'rclone was not replaced.' }
        }
        Assert-Isolated $text $name
        [IO.File]::WriteAllText((Join-Path $bin $name), $text)
    }
    [IO.Directory]::CreateDirectory("$bin\rclone") | Out-Null
    Copy-Item $rclone "$bin\rclone"
    foreach ($name in 'compose.yml', 'guards.ps1', 'fake-docker.ps1') {
        Copy-Item (Join-Path $PSScriptRoot $name) $bin
    }
    if ([IO.File]::ReadAllText("$bin\compose.yml") -notmatch '(?m)^name: fm-script-tests$') {
        throw 'The tests need their own Compose project.'
    }
}

function Start-Database {
    Set-PhotoFolder $work
    if ($PostgresBin -eq '') {
        Compose --progress quiet up --detach --wait db
        return
    }

    $data = Join-Path $work 'postgres'
    $env:FM_TEST_PGBIN = $PostgresBin
    $env:FM_TEST_TMP = Join-Path $work 'tmp'
    [IO.Directory]::CreateDirectory($env:FM_TEST_TMP) | Out-Null
    $listener = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Loopback, 0)
    $listener.Start()
    $env:PGPORT = $listener.LocalEndpoint.Port
    $listener.Stop()
    $env:PGHOST = '127.0.0.1'

    & "$PostgresBin\initdb.exe" --pgdata $data --username family_memories_admin --auth trust --encoding UTF8 `
        --locale C | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'initdb failed.' }
    # Not started directly: the server would inherit the output of this script, and CI would wait for it
    $options = "start --wait --pgdata `"$data`" --log `"$work\postgres.log`" --options `"-h 127.0.0.1`""
    $start = Start-Process "$PostgresBin\pg_ctl.exe" $options -PassThru -WindowStyle Hidden
    $null = $start.Handle
    $start.WaitForExit()
    if ($start.ExitCode -ne 0) { throw "PostgreSQL did not start: $([IO.File]::ReadAllText("$work\postgres.log"))" }
    Compose exec -T db createdb -U family_memories_admin family_memories
}

function Stop-Database {
    if ($PostgresBin -eq '') {
        if (Test-Path -LiteralPath "$bin\.env") {
            Set-PhotoFolder $work
            & docker compose --file "$bin\compose.yml" --progress quiet down --volumes --timeout 2
        }
        return
    }
    & "$PostgresBin\pg_ctl.exe" stop --pgdata (Join-Path $work 'postgres') --mode immediate | Out-Null
}

# ---- One case ----

function Case([string]$Name, [scriptblock]$Body) {
    if ($Name -notlike $Only) { return }
    $script:failed = @()
    $script:out = ''
    try {
        New-Site ($Name -split ' ')[0]
        & $Body
    }
    catch {
        $script:failed += "ERROR $_ $($_.ScriptStackTrace)"
    }
    $passed = $script:failed.Count -eq 0
    $script:results += $passed
    Write-Host "$(if ($passed) { 'pass' } else { 'FAIL' })  $Name"
    if ($passed) { return }
    foreach ($what in $script:failed) { Write-Host "        not true: $what" }
    Write-Host ($script:out -replace '(?m)^', '        | ')
}

function Check([string]$What, [bool]$IsTrue) {
    if (-not $IsTrue) { $script:failed += $What }
}

# An empty site with its own folders
function New-Site([string]$Name) {
    $root = Join-Path $work $Name
    $script:drive = Join-Path $root 'drive'
    [IO.Directory]::CreateDirectory($script:drive) | Out-Null
    Set-PhotoFolder (Join-Path $root 'photos')
    [IO.Directory]::CreateDirectory("$script:photo\originals") | Out-Null
    Set-Fault ''
    New-Cloud "$root cloud"
    # In place of the whole Google Drive, for the setup
    [IO.Directory]::CreateDirectory("$root google") | Out-Null
    [IO.File]::WriteAllText("$bin\cloud-root.txt", "$root google")
    Sql ('SET client_min_messages = warning; DROP TABLE IF EXISTS photos; ' +
        'CREATE TABLE photos (id uuid PRIMARY KEY, created_at timestamptz NOT NULL, original_format text NOT NULL, ' +
        'original_bytes bigint NOT NULL, original_sha256 bytea NOT NULL)')
}

function Set-PhotoFolder([string]$Path) {
    $script:photo = $Path
    $line = "FM_PHOTO_FOLDER='$($Path.Replace('\', '/'))'`n"
    [IO.File]::WriteAllText("$bin\.env", $line, (New-Object Text.UTF8Encoding $false))
}

# See Invoke-TestRobocopy in fakes.ps1
function Set-Fault([string]$Fault) { [IO.File]::WriteAllText("$bin\fault.txt", $Fault) }

# See Invoke-TestRclone in fakes.ps1
function Set-CloudFault([string]$Fault) { [IO.File]::WriteAllText("$bin\cloud-fault.txt", $Fault) }

# An empty folder in place of Google Drive, as the setup leaves it, and the access to it. The token is invented
function New-Cloud([string]$Path) {
    $script:cloud = $Path
    [IO.Directory]::CreateDirectory($Path) | Out-Null
    [IO.File]::WriteAllText("$Path\family-memories-backup", '')
    [IO.Directory]::CreateDirectory("$bin\secrets") | Out-Null
    $lines = '[google]', 'type = alias', "remote = $($Path.Replace('\', '/'))", 'token = invented-token', ''
    [IO.File]::WriteAllText("$bin\secrets\rclone.conf", ($lines -join "`n"), (New-Object Text.UTF8Encoding $false))
    [IO.File]::WriteAllText("$bin\secrets\ping-cloud", 'https://invented-ping/cloud')
    [IO.File]::WriteAllText("$bin\sign-ins.txt", '')
    Set-CloudFault ''
}

function Compose {
    & docker compose --file "$bin\compose.yml" @args
    if ($LASTEXITCODE -ne 0) { throw "docker compose $args failed." }
}

function Sql([string]$Query) {
    Compose exec -T db psql -U family_memories_admin -q -At -v ON_ERROR_STOP=1 -c $Query family_memories
}

# ---- Photos ----

function Get-InsertSql($Photo) {
    "INSERT INTO photos VALUES ('$($Photo.Id)', '2026-12-10T10:00:00Z', 'jpeg', $($Photo.Bytes), " +
        "decode('$($Photo.Sha)', 'hex'))"
}

# An invented original on the site: its file and, without -NoRow, its row. -Padding makes it larger
function New-Photo([switch]$NoRow, [int]$Padding) {
    $id = [guid]::NewGuid().ToString()
    $relative = "2026\12\$id.jpg"
    $file = "$script:photo\originals\$relative"
    [IO.Directory]::CreateDirectory((Split-Path $file)) | Out-Null
    [IO.File]::WriteAllText($file, "invented photo $id$(' ' * $Padding)")
    $new = [pscustomobject]@{
        Id    = $id
        Rel   = $relative
        File  = $file
        Bytes = (Get-Item $file).Length
        Sha   = (Get-FileHash $file).Hash.ToLower()
        # Where the backup puts it
        Copy  = "$script:drive\photos\originals\$relative"
    }
    if (-not $NoRow) { Sql (Get-InsertSql $new) }
    return $new
}

# Puts a copy of the photo in a folder of the backup, and returns its path
# Photos deleted on the site: their rows and their files
function Remove-Photos([object[]]$Photos) {
    Sql ("DELETE FROM photos WHERE id IN ({0})" -f (($Photos | ForEach-Object { "'$($_.Id)'" }) -join ', '))
    $Photos | ForEach-Object { Remove-Item -LiteralPath $_.File }
}

function Add-Copy($Photo, [string]$Folder, [switch]$Corrupt) {
    $path = "$script:drive\photos\$Folder\$($Photo.Rel)"
    [IO.Directory]::CreateDirectory((Split-Path $path)) | Out-Null
    $bytes = [Text.Encoding]::ASCII.GetBytes("invented photo $($Photo.Id)")
    if ($Corrupt) { $bytes[0] = 0 }
    [IO.File]::WriteAllBytes($path, $bytes)
    return $path
}

function Test-Good($Photo, [string]$File) {
    [IO.File]::Exists($File) -and (Get-FileHash -LiteralPath $File).Hash -eq $Photo.Sha
}

# How many copies the dated archives have
function Get-Archived($Photo) {
    @(Get-ChildItem "$script:drive\photos\deleted" -Recurse -File -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -eq "$($Photo.Id).jpg" }).Count
}

# ---- Running the scripts ----

function Invoke-Script([string]$Name, [string]$Arguments) {
    # The names of the dumps have a resolution of one second
    Start-Sleep -Milliseconds 1100
    $log = "$work\out.txt"
    & cmd.exe /d /c ("powershell.exe -NoProfile -ExecutionPolicy Bypass -File `"$bin\$Name`" $Arguments " +
        "> `"$log`" 2>&1 < nul")
    $script:code = $LASTEXITCODE
    $encoding = [Text.Encoding]::GetEncoding([Console]::OutputEncoding.CodePage)
    $script:out = [IO.File]::ReadAllText($log, $encoding)
}

# Without -WithCopy, it does not start the copy to Google Drive
function Invoke-Backup([string]$More = '', [switch]$WithCopy) {
    foreach ($file in 'pings.txt', 'uploads.txt') { [IO.File]::WriteAllText("$bin\$file", '') }
    if (-not $WithCopy) { $More += ' -NoCloudCopy' }
    Invoke-Script 'backup.ps1' "-Destination `"$script:drive`" $More"
}

function Invoke-Release([string]$Folder = $script:drive, [switch]$WithPublicCheck) {
    foreach ($file in 'pings.txt', 'uploads.txt') { [IO.File]::WriteAllText("$bin\$file", '') }
    $check = if ($WithPublicCheck) { '' } else { '-SkipPublicCheck' }
    Invoke-Script 'release.ps1' "$('a' * 40) $check -BackupDestination `"$Folder`""
}

function Invoke-Cloud([string]$Folder = $script:drive) {
    foreach ($file in 'pings.txt', 'uploads.txt') { [IO.File]::WriteAllText("$bin\$file", '') }
    Invoke-Script 'cloud-backup.ps1' "-Source `"$Folder`""
}

# The answers are typed in order; an empty one is Enter
function Invoke-Setup([string[]]$Answers) {
    [IO.File]::WriteAllLines("$bin\answers.txt", $Answers)
    Invoke-Script 'cloud-backup.ps1' '-Setup'
}

# The console wraps long lines, so white space is ignored
function Test-Says([string]$Text) {
    ($script:out -replace '\s', '').Contains(($Text -replace '\s', ''))
}

function Get-DumpCount { @(Get-ChildItem -LiteralPath $script:drive -Filter '*.dump' -File).Count }
function Get-Pings { [IO.File]::ReadAllText("$bin\pings.txt").Trim() }

function Check-Passed {
    Check 'the backup succeeds' ($script:code -eq 0)
    Check 'only the success ping is sent' ((Get-Pings) -eq 'ping-backup')
}

function Check-Failed {
    Check 'the backup fails' ($script:code -ne 0)
    Check 'only the failure ping is sent' ((Get-Pings) -eq 'ping-backup/fail')
}

# What the last copy uploaded, in order
function Get-Uploads { @([IO.File]::ReadAllLines("$bin\uploads.txt")) }
function Get-UploadCount { @(Get-Uploads).Count }

function Get-CloudFiles {
    @(Get-ChildItem -LiteralPath $script:cloud -Recurse -File |
            ForEach-Object { $_.FullName.Substring($script:cloud.Length + 1).Replace('\', '/') })
}

function Check-Copied {
    Check 'the copy succeeds' ($script:code -eq 0)
    Check 'only the success ping is sent' ((Get-Pings) -eq 'ping-cloud')
}

function Check-NotCopied {
    Check 'the copy fails' ($script:code -ne 0)
    Check 'only the failure ping is sent' ((Get-Pings) -eq 'ping-cloud/fail')
}
