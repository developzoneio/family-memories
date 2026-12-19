# Runs the commands as the runbook has them, from its text: copying an original back and repairing a copy from Google
# Drive (Section 4), the restore (Section 5) and a replaced server.
$runbookText = [IO.File]::ReadAllText($runbook, [Text.Encoding]::UTF8).Replace("`r", '')

# The one PowerShell block of the runbook that contains the text, with the folders of this test
function Get-Block([string]$Text) {
    $blocks = @([regex]::Matches($runbookText, '(?ms)^( *)```powershell\n(.*?)^ *```$') |
            Where-Object { $_.Groups[2].Value.Contains($Text) })
    if ($blocks.Count -ne 1) { throw "$($blocks.Count) blocks of the runbook contain: $Text" }
    $code = [regex]::Replace($blocks[0].Groups[2].Value, "(?m)^$($blocks[0].Groups[1].Value)", '')
    $code = $code.Replace('<backup-folder>', $script:drive)
    $code = $code.Replace('C:\FamilyMemories\compose.yml', "$bin\compose.yml")
    # The real rclone, with the access of the test to its local folder in place of Google Drive
    $code = $code.Replace('C:\FamilyMemories\rclone\', "$bin\rclone\")
    $code = $code.Replace('C:\FamilyMemories\secrets\rclone.conf', "$bin\secrets\rclone.conf")
    $code = $code.Replace('cd C:\FamilyMemories', "Set-Location '$bin'")
    Assert-Isolated $code 'A block of the runbook'
    return $code
}

# Runs the blocks in one session. The answers are given to Read-Host in order
function Invoke-Blocks([string[]]$Answers, [string[]]$Blocks) {
    $list = ($Answers | ForEach-Object { "'$_'" }) -join ', '
    $start = @"
. '$bin\guards.ps1'
if (`$env:FM_TEST_PGBIN) { . '$bin\fake-docker.ps1' }
`$global:answers = New-Object Collections.Queue
foreach (`$answer in @($list)) { `$global:answers.Enqueue(`$answer) }
function Read-Host(`$Prompt) { `$global:answers.Dequeue() }
"@
    $encoding = New-Object Text.UTF8Encoding $true
    [IO.File]::WriteAllText("$bin\block.ps1", "$start`n$($Blocks -join "`n")", $encoding)
    Invoke-Script 'block.ps1' ''
}

function Invoke-CopyBack($Photo) {
    Invoke-Blocks @($Photo.Id, $script:photo) @(Get-Block 'Copied back from')
}

function Get-NewestDump {
    (Get-ChildItem $script:drive -Filter '*.dump' | Sort-Object Name | Select-Object -Last 1).FullName
}

function Invoke-Restore([string]$Dump, [string]$To) {
    Compose exec -T db dropdb -U family_memories_admin --if-exists --force family_memories_restored
    Invoke-Blocks @($Dump, $To) @(
        (Get-Block '-d family_memories_restored /tmp/restore.dump')
        (Get-Block '$copies = @(')
        (Get-Block 'match the restored database.'))
}

Case 'D1 a lost original is copied back from the good copy' {
    $a = New-Photo
    $null = Add-Copy $a 'originals' -Corrupt
    $good = Add-Copy $a 'deleted\20261201'
    $null = Add-Copy $a ".copy-$([guid]::NewGuid().ToString('N'))" -Corrupt
    Remove-Item $a.File
    Invoke-CopyBack $a
    Check 'it is copied back' ((Test-Good $a $a.File) -and (Test-Says $good))
    Invoke-Backup
    Check-Passed
}

Case 'D2 a damaged original is set aside and replaced' {
    $a = New-Photo
    $null = Add-Copy $a 'originals'
    [IO.File]::WriteAllText($a.File, 'bad')
    Invoke-CopyBack $a
    Check 'it is replaced' (Test-Good $a $a.File)
    Check 'the damaged file is kept' (@(Get-ChildItem (Split-Path $a.File) -Filter '*.damaged-*').Count -eq 1)
    Invoke-Backup
    Check-Passed
}

Case 'D3 a corrupt copy is never copied back' {
    $a = New-Photo
    $null = Add-Copy $a 'originals' -Corrupt
    $null = Add-Copy $a 'deleted\20261201' -Corrupt
    Remove-Item $a.File
    Invoke-CopyBack $a
    Check 'it is refused' ($script:code -ne 0 -and (Test-Says 'No copy on the drive matches'))
    Check 'nothing is copied' (-not (Test-Path $a.File))
}

Case 'D4 a good original is left alone' {
    $a = New-Photo
    Invoke-CopyBack $a
    Check 'it says so' (Test-Says 'The original on the server is good')
    Check 'it is unchanged' (Test-Good $a $a.File)
}

# D6, D7 and E4 are findings of the independent review (issue #138, SPEC-005 plan v1.5.0, section 8)

Case 'D6 without Get-FileHash, a good original is not called lost' {
    $a = New-Photo
    $null = Add-Copy $a 'originals'
    # As in a Windows PowerShell started from PowerShell 7, whose modules it cannot load
    Invoke-Blocks @($a.Id, $script:photo) @(
        "function Get-FileHash { throw 'Get-FileHash is not recognized.' }"
        (Get-Block 'Copied back from'))
    Check 'it says the original is good' (Test-Says 'The original on the server is good')
    Check 'it does not call the photo lost' (-not (Test-Says 'No copy on the drive matches'))
}

Case 'D7 a copy that cannot be read stops the copying back' {
    $a = New-Photo
    $null = Add-Copy $a 'originals'
    Remove-Item $a.File
    $lock = [IO.File]::Open($a.Copy, 'Open', 'Read', 'None')
    try { Invoke-CopyBack $a } finally { $lock.Dispose() }
    Check 'it stops' ($script:code -ne 0)
    Check 'it names the file' (Test-Says "Cannot read $($a.Copy)")
    Check 'it does not call the photo lost' (-not (Test-Says 'No copy on the drive matches'))
    Check 'nothing is copied' (-not (Test-Path $a.File))
}

Case 'E1 a restore replaces a corrupt copy with the good one' {
    $a = New-Photo
    $b = New-Photo
    Invoke-Backup
    Check-Passed
    $null = Add-Copy $a 'originals' -Corrupt
    $null = Add-Copy $a 'deleted\20261201'
    $to = "$(Split-Path $script:photo)\restored"
    Invoke-Restore (Get-NewestDump) $to
    Check 'all match' (Test-Says 'All 2 originals match')
    Check 'the files are good' ((Test-Good $a "$to\originals\$($a.Rel)") -and (Test-Good $b "$to\originals\$($b.Rel)"))
}

Case 'E2 a restore reports a photo without a good copy' {
    $a = New-Photo
    $b = New-Photo
    Invoke-Backup
    $null = Add-Copy $a 'originals' -Corrupt
    Invoke-Restore (Get-NewestDump) "$(Split-Path $script:photo)\restored"
    Check 'it is reported' ($script:code -ne 0 -and (Test-Says 'No good original for 1 of 2') -and (Test-Says $a.Id))
    # Robocopy lists every file, so only the message counts
    Check 'the other is not' (($script:out -replace '\s', '') -notmatch "Nogoodoriginal.*$($b.Id)")
}

Case 'E3 a restore of an empty dump is not a success' {
    Invoke-Backup
    Check-Passed
    $a = New-Photo
    $null = Add-Copy $a 'originals'
    Invoke-Restore (Get-NewestDump) "$(Split-Path $script:photo)\restored"
    Check 'it is refused' ($script:code -ne 0 -and (Test-Says 'lists no photos'))
}

Case 'E4 a restore sets aside an original without a good copy, and the next backup reports it' {
    $a = New-Photo
    Invoke-Backup
    $null = Add-Copy $a 'originals' -Corrupt
    $to = "$(Split-Path $script:photo)\restored"
    Invoke-Restore (Get-NewestDump) $to
    $restored = "$to\originals\$($a.Rel)"
    Check 'it is reported' ($script:code -ne 0 -and (Test-Says 'No good original for 1 of 1'))
    Check 'no file has its name' (-not (Test-Path -LiteralPath $restored))
    Check 'the damaged file is kept' (@(Get-ChildItem (Split-Path $restored) -Filter '*.damaged-*').Count -eq 1)
    Set-PhotoFolder $to
    Invoke-Backup
    Check-Failed
    Check 'the backup calls it missing' (Test-Says 'the original is missing on the server')
}

Case 'F a replaced server is released, restored and backed up' {
    $a = New-Photo
    $b = New-Photo
    Invoke-Backup
    Check-Passed
    $dump = Get-NewestDump
    $root = Split-Path $script:photo
    Sql 'DROP TABLE photos'
    Set-PhotoFolder "$root\new-server"
    Invoke-Release
    Check 'the real backup folder stops the first release' ($script:code -ne 0)
    Invoke-Release "$root\first"
    Check 'it is released with an empty folder' ($script:code -eq 0)
    Invoke-Restore $dump $script:photo
    Check 'all match' (Test-Says 'All 2 originals match')
    foreach ($rename in 'family_memories RENAME TO family_memories_damaged',
        'family_memories_restored RENAME TO family_memories') {
        Compose exec -T db psql -U family_memories_admin -q -v ON_ERROR_STOP=1 -c "ALTER DATABASE $rename" postgres
    }
    Invoke-Backup
    Check-Passed
    Check 'the copies stay' ((Test-Good $a $a.Copy) -and (Test-Good $b $b.Copy))
}

# T6-302 review, S2: a file on the drive that differs from Google Drive is repaired, and the one in Google Drive is kept
Case 'D5 an altered copy on the drive is repaired, and Google Drive keeps the good one' {
    $row = '(?m)^\| `the file on the external drive differs from the one in Google Drive, which was kept` \|.*$'
    Check 'the runbook does not say to delete it in Google Drive' (
        [regex]::Match($runbookText, $row).Value -notmatch 'as below')
    $a = New-Photo
    $old = New-Photo -NoRow
    Remove-Item $old.File
    $archived = Add-Copy $old 'deleted\20991231'
    Invoke-Backup
    Invoke-Cloud
    Check-Copied
    foreach ($file in $a.Copy, $archived) { [IO.File]::WriteAllText($file, 'altered on the drive') }
    Invoke-Cloud
    Check-NotCopied
    Check 'it is named' ((Test-Says $a.Id) -and (Test-Says 'which was kept'))

    foreach ($photo in $a, $old) {
        Invoke-Blocks @($photo.Id) @(Get-Block 'with the copy from Google Drive')
        Check "the command succeeds for $($photo.Id)" ($script:code -eq 0)
    }
    Check 'the deleted photo comes back from Google Drive' (Test-Good $old $archived)
    Check 'the photo of the site is set aside' (-not (Test-Path $a.Copy))
    Check 'the altered files are kept' (
        @(Get-ChildItem "$script:drive\photos" -Recurse -File -Filter '*.damaged-*').Count -eq 2)
    $inCloud = @($a, $old | Where-Object { Test-Good $_ "$script:cloud\photos\$($_.Rel)" })
    Check 'Google Drive keeps both' ($inCloud.Count -eq 2)
    Invoke-Backup -WithCopy
    Check 'the backup and the copy succeed' (
        $script:code -eq 0 -and ((Get-Pings) -replace '\s+', ' ') -eq 'ping-backup ping-cloud')
    Check 'the drive has the photo of the site again' (Test-Good $a $a.Copy)
}
