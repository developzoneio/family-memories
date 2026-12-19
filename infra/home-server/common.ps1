# Shared by the other scripts of this folder. They run in the Windows PowerShell included in Windows (5.1), which reads
# files as ASCII: use no other characters here.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-StrictMode -Version Latest

$SecretsFolder = Join-Path $PSScriptRoot 'secrets'
$ComposeFile = Join-Path $PSScriptRoot 'compose.yml'

# The newest dumps that are kept, on the external drive and in Google Drive
$CopiesToKeep = 30

function Read-Secret([string]$Name) {
    $path = Join-Path $SecretsFolder $Name
    if (-not (Test-Path -LiteralPath $path)) {
        throw "The secret '$Name' is missing. Run init-secrets.ps1."
    }
    return [IO.File]::ReadAllText($path).Trim()
}

# Runs 'docker compose' with the given arguments, and stops the script if it fails.
function Invoke-Compose {
    & docker compose --file $ComposeFile @args
    if ($LASTEXITCODE -ne 0) {
        throw "'docker compose $($args -join ' ')' failed."
    }
}

# Use the exact source of the app's mount, including the .env file and any shell override.
function Get-PhotoFolder {
    # Windows PowerShell would read Docker's UTF-8 output with the code page of the console, and get a path with
    # Vietnamese letters wrong. A file is read as UTF-8.
    $file = [IO.Path]::GetTempFileName()
    try {
        Invoke-Compose config --format json --output $file | Out-Null
        $config = [IO.File]::ReadAllText($file) | ConvertFrom-Json
    }
    finally {
        [IO.File]::Delete($file)
    }
    $mount = $config.services.app.volumes | Where-Object { $_.target -eq '/data/photos' }
    return $mount.source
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

function Get-ArchiveDays([string]$PhotoBackup) {
    $deleted = Join-Path $PhotoBackup 'deleted'
    if ($null -eq (Get-PlainDirectory $deleted)) { return }
    Get-ChildItem -LiteralPath $deleted -Directory -Force | Where-Object {
        $_.Name -match '^\d{8}$' -and $null -ne (Get-PlainDirectory $_.FullName)
    }
}

# Newest first
function Get-Backups([string]$Folder) {
    Get-ChildItem -LiteralPath $Folder -File |
        Where-Object { $_.Name -match '^family-memories-\d{8}-\d{6}\.dump$' } |
        Sort-Object Name -Descending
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

# Starts the copy to Google Drive (SPEC-006 plan, section 5). Its failure is a warning only: the backup on the external
# drive stays good, and the check "cloud" alerts by itself.
function Start-CloudCopy([string]$Folder) {
    try {
        & (Join-Path $PSScriptRoot 'cloud-backup.ps1') -Source $Folder
    }
    catch {
        Write-Warning "The backup on the external drive is good, but the copy to Google Drive failed: $_"
    }
}

# Tells Healthchecks.io that a check passed or, with -Failed, that it failed. The address is a secret: never print it.
# A ping that cannot be sent is a warning; with -Required it stops the script, so a scheduled task reports a non-zero
# result (runbook C-12).
function Send-Ping([string]$SecretName, [switch]$Failed, [switch]$Required) {
    try {
        $address = Read-Secret $SecretName
        if ($Failed) {
            $address += '/fail'
        }
        Invoke-WebRequest $address -UseBasicParsing -TimeoutSec 30 | Out-Null
    }
    catch {
        # Not the exception message: it could contain the address
        if ($Required) {
            throw "Could not send the ping '$SecretName'."
        }
        Write-Warning "Could not send the ping '$SecretName'."
    }
}
