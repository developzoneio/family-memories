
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

# Runs the real rclone with a local folder in place of Google Drive, and writes down what it uploads. cloud-fault.txt
# asks for one fault in the copy of the photos, as soon as it can happen:
#   interrupt        the connection is cut off during a large file
#   damage <path>    that file in Google Drive is altered, with the same size and date; lose <path>: it is gone
#   backup <folder>  a backup runs to the end in the meantime
#   again <folder>   another copy starts, and must fail
#   error <text>     rclone fails with this message
# or, until the test changes it:
#   no-checksum [<path>]  Google has no checksums, and that file is altered
#   space <bytes free>
#   duplicate <path>      Google Drive has that file twice, with the same name
#   garbled               the list of files is cut off
function Invoke-TestRclone {
    $words = [string[]]$args
    $configFile = $words[[Array]::IndexOf($words, '--config') + 1]
    if ($words[0] -eq 'config') { return New-TestAccess $words $configFile }
    $config = [IO.File]::ReadAllText($configFile)
    if ($config -notmatch '(?m)^type = alias$' -or $config -notmatch '(?m)^remote = [A-Z]:/.*/fm-script-tests-') {
        throw 'A test tried to reach something other than its own folder.'
    }
    $cloud = [regex]::Match($config, '(?m)^remote = (.*)$').Groups[1].Value
    # Like Google Drive, the access starts in the backup folder once the setup has saved its ID
    $folder = [regex]::Match($config, '(?m)^root_folder_id = invented-id-(.*)$')
    $env:RCLONE_CONFIG_GOOGLE_REMOTE = $null
    if ($folder.Success) {
        $cloud = "$cloud/$($folder.Groups[1].Value)"
        $env:RCLONE_CONFIG_GOOGLE_REMOTE = $cloud
    }
    $log = $words[[Array]::IndexOf($words, '--log-file') + 1]
    $words[[Array]::IndexOf($words, '--log-level') + 1] = 'INFO'
    $faultFile = Join-Path $PSScriptRoot 'cloud-fault.txt'
    $fault, $detail = [IO.File]::ReadAllText($faultFile).Trim() -split ' ', 2
    $global:LASTEXITCODE = 0

    if ($words[0] -eq 'about') {
        return "{`"free`": $(if ($fault -eq 'space') { $detail } else { 1TB })}"
    }
    $isPhotoCopy = $words[0] -eq 'copy' -and $words -contains 'google:photos'
    if ($isPhotoCopy -and $fault -in 'interrupt', 'backup', 'again', 'error') {
        [IO.File]::WriteAllText($faultFile, '')
        if ($fault -eq 'error') {
            [IO.File]::WriteAllText($log, "2026/12/17 17:00:00 ERROR : $detail`n")
            $global:LASTEXITCODE = 1
            return
        }
        if ($fault -eq 'interrupt') { $words += '--max-transfer', '5M', '--cutoff-mode', 'hard' }
    }
    $output = & (Join-Path $PSScriptRoot 'rclone\rclone.exe') @words
    $code = $LASTEXITCODE
    if ($words[0] -eq 'copy') {
        $copied = [IO.File]::ReadAllLines($log) -match ': Copied ' -replace '^.*? INFO  : (.*): Copied .*$', '$1'
        $lines = ($copied | ForEach-Object { "$_`n" }) -join ''
        [IO.File]::AppendAllText((Join-Path $PSScriptRoot 'uploads.txt'), $lines)
    }
    if ($isPhotoCopy -and $fault -in 'damage', 'lose', 'no-checksum' -and [IO.File]::Exists("$cloud/$detail")) {
        if ($fault -eq 'lose') { [IO.File]::Delete("$cloud/$detail") } else { Set-DamagedFile "$cloud/$detail" }
        [IO.File]::WriteAllText($faultFile, $(if ($fault -eq 'no-checksum') { $fault }))
    }
    if ($isPhotoCopy -and $fault -in 'backup', 'again') {
        $name, $option = 'backup.ps1', '-Destination'
        if ($fault -eq 'again') { $name, $option = 'cloud-backup.ps1', '-Source' }
        # The backup would start a copy of its own
        $more = @(if ($fault -eq 'backup') { '-NoCloudCopy' })
        $null = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot $name) `
            $option $detail @more
        if (($LASTEXITCODE -eq 0) -ne ($fault -eq 'backup')) { throw "Wrong result of $name during the copy." }
    }
    if ($fault -eq 'no-checksum') { $output = $output -replace ',"Hashes":\{[^}]*\}', '' }
    # Google Drive gives every file and folder an ID
    $output = $output -replace '"Name":"([^"]*)"', '"Name":"$1","ID":"invented-id-$1"'
    if ($words[0] -eq 'lsjson' -and $fault -eq 'duplicate') {
        $output = foreach ($line in $output) {
            if ($line.Contains("`"Path`":`"$detail`"")) { "$($line.TrimEnd(','))," }
            $line
        }
    }
    if ($words[0] -eq 'lsjson' -and $fault -eq 'garbled') { $output = @($output) | Select-Object -SkipLast 1 }
    $global:LASTEXITCODE = $code
    $output
}

# Stands in for Google's sign-in: rclone config create, with the folder in cloud-root.txt in place of the whole Google
# Drive. Each sign-in gets a new invented token; with cloud-fault.txt 'cancel', it is cancelled. Like rclone, it prints
# what it saved, and writes down the client and the permission in sign-ins.txt.
function New-TestAccess([string[]]$Words, [string]$File) {
    if ($Words[1] -ne 'create' -or $Words[2] -ne 'google' -or $Words[3] -ne 'drive') {
        throw "rclone config $($Words[1]) is not faked."
    }
    $option = @{}
    for ($i = 4; $i -lt $Words.Count -and $Words[$i] -notlike '--*'; $i += 2) { $option[$Words[$i]] = $Words[$i + 1] }
    $signIns = Join-Path $PSScriptRoot 'sign-ins.txt'
    [IO.File]::AppendAllText($signIns, "$($option.client_id) $($option.scope)`n")
    # Like rclone, on the error output while it waits for the browser; the other lines must stay hidden
    Write-Error "NOTICE: Config: client_secret = $($option.client_secret)"
    Write-Error ("NOTICE: If your browser doesn't open automatically go to the following link: " +
        'http://127.0.0.1:53682/auth?state=invented-state')
    $faultFile = Join-Path $PSScriptRoot 'cloud-fault.txt'
    if ([IO.File]::ReadAllText($faultFile).Trim() -eq 'cancel') {
        [IO.File]::WriteAllText($faultFile, '')
        $global:LASTEXITCODE = 1
        return
    }
    $root = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'cloud-root.txt')).Replace('\', '/')
    $token = "invented-token-$(@([IO.File]::ReadAllLines($signIns)).Count)"
    $lines = '[google]', 'type = alias', "remote = $root", "client_id = $($option.client_id)",
        "client_secret = $($option.client_secret)", "scope = $($option.scope)", "token = $token", ''
    [IO.File]::WriteAllText($File, ($lines -join "`n"))
    $global:LASTEXITCODE = 0
    $lines
}

# Gives the answers of answers.txt to the script, in order, in place of the keyboard
function Read-TestAnswer([string]$Prompt, [switch]$AsSecureString) {
    $file = Join-Path $PSScriptRoot 'answers.txt'
    $answers = @([IO.File]::ReadAllLines($file))
    if ($answers.Count -eq 0) { throw "No answer for: $Prompt" }
    [IO.File]::WriteAllLines($file, [string[]]@($answers | Select-Object -Skip 1))
    if ($AsSecureString) {
        $secure = New-Object Security.SecureString
        foreach ($character in $answers[0].ToCharArray()) { $secure.AppendChar($character) }
        return $secure
    }
    return $answers[0]
}

# Alters a file, and keeps its size and date
function Set-DamagedFile([string]$Path) {
    $date = [IO.File]::GetLastWriteTimeUtc($Path)
    $bytes = [IO.File]::ReadAllBytes($Path)
    $bytes[0] = $bytes[0] -bxor 255
    [IO.File]::WriteAllBytes($Path, $bytes)
    [IO.File]::SetLastWriteTimeUtc($Path, $date)
}
