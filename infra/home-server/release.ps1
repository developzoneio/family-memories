# Installs one version, or returns to an earlier one (SPEC-003 plan 5): release.ps1 <full commit SHA>
param(
    [Parameter(Mandatory)]
    [ValidatePattern('^[0-9a-f]{40}$')]
    [string]$Commit,

    # For the first release, when the public address does not exist yet, and for tests
    [switch]$SkipPublicCheck,

    # The backup folder, passed to backup.ps1 as -Destination (runbook Step 4)
    [string]$BackupDestination
)

. (Join-Path $PSScriptRoot 'common.ps1')

$SettingsFile = Join-Path $PSScriptRoot '.env'

function Invoke-Step([string]$Name, [scriptblock]$Action) {
    Write-Host "==> $Name"
    try {
        & $Action
    }
    catch {
        throw "FAILED at step '$Name': $_"
    }
}

function Test-PublicSite {
    $site = "https://$(Read-Secret 'public-domain')"
    for ($attempt = 1; $attempt -le 12; $attempt++) {
        try {
            $version = Invoke-RestMethod "$site/version.json" -UseBasicParsing -TimeoutSec 15
            if ($version.commit -eq $Commit) {
                # An error status is an exception
                Invoke-RestMethod "$site/api/health/live" -UseBasicParsing -TimeoutSec 15 | Out-Null
                Invoke-RestMethod "$site/api/health/ready" -UseBasicParsing -TimeoutSec 15 | Out-Null
                return
            }
        }
        catch {
            Write-Host "Attempt ${attempt}: not ready yet."
        }
        Start-Sleep -Seconds 10
    }
    throw "The public address does not run $Commit, or is not healthy."
}

function Read-Database([string]$Query) {
    return Invoke-Compose exec -T db psql --username family_memories_admin --no-align --tuples-only `
        --set ON_ERROR_STOP=1 --command $Query family_memories
}

# An empty folder in place of the real one would look as if every photo was lost
function Initialize-PhotoFolder {
    $folder = Get-PhotoFolder
    if (Test-Path -LiteralPath $folder -PathType Container) { return }
    # Before the first release with photos there is no such table
    if ((Read-Database "SELECT to_regclass('public.photos') IS NOT NULL") -eq 't' -and
        (Read-Database 'SELECT EXISTS (SELECT FROM photos)') -eq 't') {
        throw "The photo folder $folder does not exist, but the site has photos. Check FM_PHOTO_FOLDER and its disk."
    }
    [IO.Directory]::CreateDirectory($folder) | Out-Null
}

if (Test-Path -LiteralPath $SettingsFile) {
    $settings = [IO.File]::ReadAllText($SettingsFile)
    $oldCommit = [regex]::Match($settings, '(?m)^FM_COMMIT=([0-9a-f]{40})\r?$')
    if ($oldCommit.Success) {
        Write-Host "Running now: $($oldCommit.Groups[1].Value)"
    }
}
else {
    $settings = ''
}

# Overrides the file .env until the new version is started
$previous = $env:FM_COMMIT
$env:FM_COMMIT = $Commit
try {
    # Versions never change once published, so what is already here is not downloaded again
    Invoke-Step 'Download' { Invoke-Compose pull --quiet --policy missing app db cloudflared }
    Invoke-Step 'Start the database' { Invoke-Compose up --detach --wait db }
    Invoke-Step 'Prepare the photo folder' { Initialize-PhotoFolder }
    Invoke-Step 'Back up the database and photos' {
        & (Join-Path $PSScriptRoot 'backup.ps1') -Destination $BackupDestination
    }
    Invoke-Step 'Migrate the database' { Invoke-Compose run --rm --no-deps -T migrate }
    Invoke-Step 'Start the new version' {
        Invoke-Compose up --detach --wait --wait-timeout 180
        $remaining = [regex]::Replace($settings, '(?m)^[ \t]*(?:export[ \t]+)?FM_COMMIT[ \t]*=[^\r\n]*(?:\r?\n|$)', '')
        [IO.File]::WriteAllText($SettingsFile, "FM_COMMIT=$Commit`n$remaining")
    }
    if ($SkipPublicCheck) {
        Write-Host 'The public address was not checked.'
    }
    else {
        Invoke-Step 'Check the public address' { Test-PublicSite }
    }
}
finally {
    $env:FM_COMMIT = $previous
}

Write-Host "Released $Commit."
