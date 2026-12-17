# The tests themselves must never reach the live server

Case 'S1 a script that names production is not run' {
    $lines = @(
        'cd C:\FamilyMemories', '-Destination E:\Backup', 'docker compose -p family-memories-server up',
        'Get-ScheduledTask', 'schtasks /create', 'Invoke-WebRequest $address')
    foreach ($line in $lines) {
        $refused = $false
        try { Assert-Isolated $line 'test' } catch { $refused = $true }
        Check "refuses: $line" $refused
    }
    foreach ($path in 'E:\x', 'C:\FamilyMemories\x') {
        $refused = $false
        try { Assert-SafeFolder $path } catch { $refused = $true }
        Check "refuses the folder $path" $refused
    }
}

Case 'S2 a call that slipped through fails, also in the copies' {
    $calls = 'Register-ScheduledTask -TaskName x', 'Invoke-WebRequest http://127.0.0.1', 'Invoke-RestMethod x'
    foreach ($call in $calls) {
        [IO.File]::WriteAllText("$bin\slip.ps1", ". (Join-Path `$PSScriptRoot 'common.ps1')`n$call`n'reached'")
        Invoke-Script 'slip.ps1' ''
        Check "stopped: $call" ($script:code -ne 0 -and (Test-Says 'A test called') -and -not (Test-Says 'reached'))
    }
}
