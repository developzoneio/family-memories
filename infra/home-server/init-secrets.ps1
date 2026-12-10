# Creates the secrets of the home server (SPEC-003 plan 4). Run once, before the first release.
# It asks for every value; the parameters exist for tests.
param(
    [string]$Domain,
    [securestring]$TunnelToken,
    [securestring]$SitePing,
    [securestring]$BackupPing
)

. (Join-Path $PSScriptRoot 'common.ps1')

if (Test-Path -LiteralPath $SecretsFolder) {
    throw "$SecretsFolder already exists, so nothing was changed. New passwords would not match the database."
}

function ConvertTo-PlainText([securestring]$Value) {
    return (New-Object Net.NetworkCredential('', $Value)).Password.Trim()
}

function Read-Masked([securestring]$Value, [string]$Prompt) {
    if ($null -eq $Value) {
        $Value = Read-Host $Prompt -AsSecureString
    }
    return ConvertTo-PlainText $Value
}

# Letters and digits only, so the password is safe inside a connection string
function New-Password {
    $bytes = New-Object byte[] 24
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    $generator.GetBytes($bytes)
    $generator.Dispose()
    return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}

# Only this account, the administrators and Windows itself
function Protect-Folder([string]$Path) {
    $account = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    & icacls $Path /inheritance:r /grant:r "*${account}:(OI)(CI)F" '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' |
        Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "Could not restrict the permissions of $Path."
    }
}

if ($Domain -eq '') {
    $Domain = Read-Host 'Public address, without https://'
}
$Domain = $Domain.Trim().ToLowerInvariant()
$token = Read-Masked $TunnelToken 'Cloudflare tunnel token (hidden)'
$site = Read-Masked $SitePing 'Ping address of the check "site" (hidden)'
$backup = Read-Masked $BackupPing 'Ping address of the check "backup" (hidden)'

if ($Domain -notmatch '^([a-z0-9-]+\.)+[a-z]{2,}$') {
    throw 'The public address must look like photos.example.com.'
}
if ($token -notmatch '^eyJ[A-Za-z0-9+/=_-]+$') {
    throw 'The tunnel token must be the long text that starts with eyJ, without the rest of the command.'
}
if ($site -notmatch '^https://\S+$' -or $backup -notmatch '^https://\S+$' -or $site -eq $backup) {
    throw 'The two ping addresses must be different and start with https://.'
}

$adminPassword = New-Password
$appPassword = New-Password
# GSS encryption is off because the image has no Kerberos, which would log a harmless but confusing error
$connection = 'Host=db;Database=family_memories;Username={0};Password={1};GSS Encryption Mode=Disable'
$secrets = @{
    'public-domain'               = $Domain
    'tunnel-token'                = $token
    'ping-site'                   = $site
    'ping-backup'                 = $backup
    'db-admin-password'           = $adminPassword
    'db-app-password'             = $appPassword
    'migration-connection-string' = $connection -f 'family_memories_admin', $adminPassword
    'app-connection-string'       = $connection -f 'family_memories_app', $appPassword
}

# The scripts too: anyone able to change them could read the secrets
Protect-Folder $PSScriptRoot
try {
    New-Item -ItemType Directory $SecretsFolder | Out-Null
    Protect-Folder $SecretsFolder
    foreach ($name in $secrets.Keys) {
        [IO.File]::WriteAllText((Join-Path $SecretsFolder $name), $secrets[$name])
    }
}
catch {
    # Half a set of secrets would block the next attempt
    Remove-Item -LiteralPath $SecretsFolder -Recurse -Force -ErrorAction SilentlyContinue
    throw
}

Write-Host "Created $($secrets.Count) secrets in $SecretsFolder."
