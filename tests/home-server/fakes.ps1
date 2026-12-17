
# ---- Added to the copy of common.ps1 by run-tests.ps1 ----
. (Join-Path $PSScriptRoot 'guards.ps1')
if ($env:FM_TEST_PGBIN) { . (Join-Path $PSScriptRoot 'fake-docker.ps1') }

# Writes down the pings instead of sending them
function Send-Ping([string]$SecretName, [switch]$Failed, [switch]$Required) {
    $line = "$SecretName$(if ($Failed) { '/fail' })`n"
    [IO.File]::AppendAllText((Join-Path $PSScriptRoot 'pings.txt'), $line)
}

# Runs the real Robocopy, and then does the damage that fault.txt asks for:
#   drive            the drive fails
#   corrupt-once     the first copy arrives damaged; corrupt-always: every copy
#   sql <statement>  the site changes its database during the backup; a DELETE also deletes the file in victim.txt
function Invoke-TestRobocopy {
    $faultFile = Join-Path $PSScriptRoot 'fault.txt'
    $fault = [IO.File]::ReadAllText($faultFile).Trim()
    $stage = $args[1]
    if ($fault -eq 'drive') {
        $global:LASTEXITCODE = 16
        return
    }
    if ($fault -like 'sql *') {
        $null = & docker compose --file $ComposeFile exec -T db psql -U family_memories_admin -q `
            -c $fault.Substring(4) family_memories
    }
    if ($fault -like 'sql DELETE*') {
        Remove-Item -LiteralPath ([IO.File]::ReadAllText((Join-Path $PSScriptRoot 'victim.txt')))
    }
    & robocopy.exe @args
    $code = $LASTEXITCODE
    if ($fault -in 'corrupt-once', 'corrupt-always') {
        foreach ($file in Get-ChildItem -LiteralPath $stage -File) {
            $bytes = [IO.File]::ReadAllBytes($file.FullName)
            $bytes[0] = $bytes[0] -bxor 255
            [IO.File]::WriteAllBytes($file.FullName, $bytes)
        }
    }
    if ($fault -ne 'corrupt-always') { [IO.File]::WriteAllText($faultFile, '') }
    $global:LASTEXITCODE = $code
}
