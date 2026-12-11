# Creates the Admin, or replaces a forgotten username and password (SPEC-004 plan 5).
# The application itself asks for both. This script never sees them, and accepts no parameter.
[CmdletBinding()]
param()

. (Join-Path $PSScriptRoot 'common.ps1')

# 'exit' and not 'throw': at a prompt, an exception would leave an older exit code behind
function Stop-Script([string]$Reason) {
    Write-Host $Reason -ForegroundColor Red
    exit 1
}

if ($MyInvocation.ExpectingInput -or [Console]::IsInputRedirected -or [Console]::IsOutputRedirected) {
    Stop-Script 'Run this in a PowerShell window, without a pipe or a redirection: the password must be typed.'
}

try {
    $health = Invoke-Compose ps --format '{{.Health}}' app
}
catch {
    Stop-Script ('Docker did not answer, or no version is released yet; the reason is above. ' +
        'Start Docker Desktop and try again. Nothing was changed.')
}
if ($health -ne 'healthy') {
    Stop-Script ('The application is not running, or not ready yet. ' +
        "See 'After a power cut or a restart' in the runbook. Nothing was changed.")
}

try {
    Invoke-Compose exec app dotnet FamilyMemories.Api.dll set-admin
}
catch {
    Write-Host 'The Admin was NOT saved. The reason is above.' -ForegroundColor Red
    exit $LASTEXITCODE
}
