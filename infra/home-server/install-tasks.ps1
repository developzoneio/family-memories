# Creates or updates the two scheduled tasks (SPEC-003 plan 3). They run while you are signed in, even with the screen
# locked, so Windows stores no password. -Remove deletes them.
# -NoBackupTask creates only the health ping, and deletes the backup task if it exists: the backup is then run by hand
# (plan OQ-307).
param(
    [switch]$Remove,
    [switch]$NoBackupTask
)

. (Join-Path $PSScriptRoot 'common.ps1')

$BackupTask = 'Family Memories - Backup'

$tasks = @{
    'Family Memories - Health ping' = @{
        Script  = 'ping.ps1'
        Trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
    }
    $BackupTask                     = @{
        Script  = 'backup.ps1'
        Trigger = New-ScheduledTaskTrigger -Daily -At '03:00'
    }
}

if ($NoBackupTask -and -not $Remove) {
    $tasks.Remove($BackupTask)
    if (Get-ScheduledTask -TaskName $BackupTask -ErrorAction SilentlyContinue) {
        Unregister-ScheduledTask -TaskName $BackupTask -Confirm:$false
        Write-Host "Removed the task '$BackupTask'."
    }
}

foreach ($name in $tasks.Keys) {
    if ($Remove) {
        # The backup task does not exist when the tasks were created with -NoBackupTask
        if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) {
            Unregister-ScheduledTask -TaskName $name -Confirm:$false
            Write-Host "Removed the task '$name'."
        }
        continue
    }

    $script = Join-Path $PSScriptRoot $tasks[$name].Script
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -WorkingDirectory $PSScriptRoot `
        -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$script`""
    # A run missed while the computer was off starts as soon as possible
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
        -ExecutionTimeLimit (New-TimeSpan -Hours 1)
    $account = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $principal = New-ScheduledTaskPrincipal -UserId $account -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $name -Action $action -Trigger $tasks[$name].Trigger -Settings $settings `
        -Principal $principal -Force | Out-Null
    Write-Host "Created the task '$name'."
}
