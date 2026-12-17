# Keeps the script tests away from the live server, which can be the same computer (SPEC-006 tasks, section 1 rule 5).

# Every script and runbook command passes through this before it runs
function Assert-Isolated([string]$Text, [string]$Name) {
    $forbidden = @(
        'C:\\FamilyMemories', 'family-memories-server', '\bE:',
        'ScheduledTask', 'schtasks', 'Invoke-WebRequest')
    foreach ($pattern in $forbidden) {
        if ($Text -match $pattern) { throw "$Name is not isolated: it contains $pattern" }
    }
}

function Assert-SafeFolder([string]$Path) {
    $full = [IO.Path]::GetFullPath($Path)
    if ($full -match '^E:|^C:\\FamilyMemories') { throw "$full is not a folder for tests." }
}

# A function hides the cmdlet with the same name, so a call that slipped through fails instead of doing something
function Stop-ForbiddenCall([string]$Name) { throw "A test called $Name." }
function Register-ScheduledTask { Stop-ForbiddenCall 'Register-ScheduledTask' }
function Unregister-ScheduledTask { Stop-ForbiddenCall 'Unregister-ScheduledTask' }
function Set-ScheduledTask { Stop-ForbiddenCall 'Set-ScheduledTask' }
function Start-ScheduledTask { Stop-ForbiddenCall 'Start-ScheduledTask' }
function Invoke-WebRequest { Stop-ForbiddenCall 'Invoke-WebRequest' }
function Invoke-RestMethod { Stop-ForbiddenCall 'Invoke-RestMethod' }
