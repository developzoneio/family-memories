# Shared by the other scripts of this folder. They run in the Windows PowerShell included in Windows (5.1), which reads
# files as ASCII: use no other characters here.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
Set-StrictMode -Version Latest

$SecretsFolder = Join-Path $PSScriptRoot 'secrets'
$ComposeFile = Join-Path $PSScriptRoot 'compose.yml'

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
