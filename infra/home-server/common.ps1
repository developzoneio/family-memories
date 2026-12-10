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

# Tells Healthchecks.io that a check passed or, with -Failed, that it failed. The address is a secret: never print it.
function Send-Ping([string]$SecretName, [switch]$Failed) {
    try {
        $address = Read-Secret $SecretName
        if ($Failed) {
            $address += '/fail'
        }
        Invoke-WebRequest $address -UseBasicParsing -TimeoutSec 30 | Out-Null
    }
    catch {
        Write-Warning "Could not send the ping '$SecretName'."
    }
}
