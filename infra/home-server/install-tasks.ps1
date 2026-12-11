# Creates or updates the two scheduled tasks (SPEC-003 plan 3). They run while you are signed in, even with the screen
# locked, so Windows stores no password. -Remove deletes them.
param(
    [switch]$Remove
)

. (Join-Path $PSScriptRoot 'common.ps1')

$tasks = @{
    'Family Memories - Health ping' = @{
        Script  = 'ping.ps1'
        Trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
    }
    'Family Memories - Backup'      = @{
        Script  = 'backup.ps1'
        Trigger = New-ScheduledTaskTrigger -Daily -At '03:00'
    }
}

foreach ($name in $tasks.Keys) {
    if ($Remove) {
        Unregister-ScheduledTask -TaskName $name -Confirm:$false
        Write-Host "Removed the task '$name'."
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
