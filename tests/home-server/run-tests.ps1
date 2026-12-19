#requires -PSEdition Desktop
# Tests the scripts of infra/home-server and the commands of its runbook, in the Windows PowerShell 5.1 that runs them
# on the server. It tests copies, in a temporary folder, with invented photos, and a local folder in place of Google
# Drive, which rclone (get-rclone.ps1) copies to. Pings are written to a file, and nothing
# reaches C:\FamilyMemories, the drive E:, the scheduled tasks or the containers of the server (guards.ps1).
#
#   powershell -ExecutionPolicy Bypass -File tests\home-server\run-tests.ps1
#
# The database runs in its own Docker Compose project, or, with -PostgresBin, as a temporary PostgreSQL without Docker.
param(
    # Only the cases whose name matches, for example 'B5*'
    [string]$Only = '*',

    # The bin folder of a PostgreSQL for Windows. CI uses it, because its Windows computers cannot run Linux containers
    [string]$PostgresBin,

    # Other scripts to test, for example a copy that was broken on purpose
    [string]$Scripts = (Join-Path $PSScriptRoot '..\..\infra\home-server')
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

# PowerShell 7 passes its own modules on, and 5.1 cannot load them
$env:PSModulePath = [Environment]::GetEnvironmentVariable('PSModulePath', 'Machine')

# Before the guards, which stop every download
$rclone = & (Join-Path $PSScriptRoot 'get-rclone.ps1')
. (Join-Path $PSScriptRoot 'guards.ps1')
$runbook = Join-Path $PSScriptRoot '..\..\docs\operations\home-server-runbook.md'
$work = Join-Path ([IO.Path]::GetTempPath()) "fm-script-tests-$PID"
$bin = Join-Path $work 'bin'
Assert-SafeFolder $work
[IO.Directory]::CreateDirectory($bin) | Out-Null
foreach ($name in 'COMPOSE_PROJECT_NAME', 'COMPOSE_FILE', 'FM_PHOTO_FOLDER', 'FM_COMMIT', 'FM_TEST_PGBIN') {
    [Environment]::SetEnvironmentVariable($name, $null)
}

. (Join-Path $PSScriptRoot 'harness.ps1')
try {
    Copy-Scripts
    # Here, because a function loaded inside another function is gone when that one ends
    if ($PostgresBin -ne '') { . (Join-Path $bin 'fake-docker.ps1') }
    Start-Database
    . (Join-Path $PSScriptRoot 'guards.tests.ps1')
    . (Join-Path $PSScriptRoot 'backup.tests.ps1')
    . (Join-Path $PSScriptRoot 'runbook.tests.ps1')
    . (Join-Path $PSScriptRoot 'cloud.tests.ps1')
    . (Join-Path $PSScriptRoot 'setup.tests.ps1')
}
finally {
    Stop-Database
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}

$failures = @($results | Where-Object { $_ -eq $false }).Count
Write-Host "$($results.Count - $failures) passed, $failures failed"
if ($results.Count -eq 0) { throw "No case matches '$Only'." }
if ($failures -gt 0) { exit 1 }
