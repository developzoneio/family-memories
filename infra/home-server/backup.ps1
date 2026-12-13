# Backs up the database to the external drive (SPEC-003 FR-314). Run by hand and before each release (plan OQ-307).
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

function Backup-Database([string]$Folder) {
    New-Item -ItemType Directory $Folder -Force | Out-Null
    $name = 'family-memories-{0}.dump' -f (Get-Date -Format 'yyyyMMdd-HHmmss')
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
        Move-Item -LiteralPath $partial $file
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

# Deletes the oldest backups. Only files named exactly like a backup are considered.
function Remove-OldBackup([string]$Folder) {
    Get-ChildItem -LiteralPath $Folder -File |
        Where-Object { $_.Name -match '^family-memories-\d{8}-\d{6}\.dump$' } |
        Sort-Object Name -Descending |
        Select-Object -Skip $CopiesToKeep |
        Remove-Item
}

try {
    if ($Destination -eq '') {
        $Destination = Find-BackupFolder
    }
    $file = Backup-Database $Destination
    Remove-OldBackup $Destination
}
catch {
    Send-Ping 'ping-backup' -Failed
    throw
}

Send-Ping 'ping-backup'
Write-Host "Backed up to $file."
