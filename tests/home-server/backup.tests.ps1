# backup.ps1 and release.ps1 (SPEC-005 plan, section 9). B1 to B7 are the findings of its security review.

Case 'B1a a copy corrupted once is copied again' {
    $a = New-Photo
    Set-Fault 'corrupt-once'
    Invoke-Backup
    Check-Passed
    Check 'the drive has a good copy' (Test-Good $a $a.Copy)
}

Case 'B1b a copy corrupted every time does not blame the original' {
    $a = New-Photo
    Set-Fault 'corrupt-always'
    Invoke-Backup
    Check-Failed
    Check 'the photo is named' (Test-Says $a.Id)
    Check 'the original is not called damaged' (-not (Test-Says 'is damaged'))
    Check 'the original is called good' (Test-Says 'original on the server is good')
    Check 'the dump is kept' ((Get-DumpCount) -eq 1)
    Check 'no corrupt copy is kept' (-not (Test-Path -LiteralPath $a.Copy))
}

Case 'B1c a damaged original is reported, with the good copy' {
    $a = New-Photo
    $good = Add-Copy $a 'deleted\20261201'
    [IO.File]::WriteAllText($a.File, ('x' * $a.Bytes))
    Invoke-Backup
    Check-Failed
    Check 'the original is called damaged' (Test-Says 'is damaged')
    Check 'the good copy is named' (Test-Says $good)
    Check 'the dump is kept' ((Get-DumpCount) -eq 1)
}

Case 'B2a only the copy with the right checksum is named' {
    $a = New-Photo
    $bad = Add-Copy $a 'originals' -Corrupt
    $good = Add-Copy $a 'deleted\20261201'
    Remove-Item $a.File
    Invoke-Backup
    Check-Failed
    Check 'the good copy is named' (Test-Says $good)
    Check 'the corrupt copy is not named' (-not (Test-Says $bad))
}

Case 'B2b with corrupt copies only, none is named' {
    $a = New-Photo
    $first = Add-Copy $a 'originals' -Corrupt
    $second = Add-Copy $a 'deleted\20261201' -Corrupt
    Remove-Item $a.File
    Invoke-Backup
    Check-Failed
    Check 'the photo is named' (Test-Says $a.Id)
    Check 'no copy is named' (-not (Test-Says $first) -and -not (Test-Says $second))
    Check 'it says that none matches' (Test-Says 'none matches')
}

Case 'B3a an empty database moves, erases and keeps nothing' {
    $a = New-Photo
    Invoke-Backup
    Check-Passed
    Sql 'DELETE FROM photos'
    Remove-Item $a.File
    Invoke-Backup
    Check-Failed
    Check 'the copy stays' (Test-Good $a $a.Copy)
    Check 'nothing is archived' ((Get-Archived $a) -eq 0)
    Check 'there is no new dump' ((Get-DumpCount) -eq 1)
}

Case 'B3b -AllPhotosDeleted moves them, and the next backup is ordinary' {
    $a = New-Photo
    Invoke-Backup
    Sql 'DELETE FROM photos'
    Remove-Item $a.File
    Invoke-Backup '-AllPhotosDeleted'
    Check-Passed
    Check 'the copy is archived' ((Get-Archived $a) -eq 1)
    Check 'the copy is moved' (-not (Test-Path -LiteralPath $a.Copy))
    Invoke-Backup
    Check-Passed
}

Case 'B4 a clock behind the newest dump stops before anything' {
    $a = New-Photo
    $old = New-Photo -NoRow
    Remove-Item $old.File
    $archived = Add-Copy $old 'deleted\20261201'
    $gone = New-Photo -NoRow
    Remove-Item $gone.File
    $null = Add-Copy $gone 'originals'
    1..30 | ForEach-Object {
        [IO.File]::WriteAllText(("$script:drive\family-memories-209901{0:00}-000000.dump" -f $_), 'x')
    }
    Invoke-Backup
    Check-Failed
    Check 'the 30 dumps stay' ((Get-DumpCount) -eq 30)
    Check 'the archived copy stays' (Test-Path -LiteralPath $archived)
    Check 'nothing is moved' (Test-Path -LiteralPath $gone.Copy)
    Check 'nothing is copied' (-not (Test-Path -LiteralPath $a.Copy))
    Check 'it names the clock' (Test-Says 'clock')
}

Case 'B5a one unreadable original does not cost the others' {
    $a = New-Photo
    $b = New-Photo
    $c = New-Photo
    $good = Add-Copy $b 'deleted\20261201'
    $lock = [IO.File]::Open($b.File, 'Open', 'Read', 'None')
    try { Invoke-Backup } finally { $lock.Dispose() }
    Check-Failed
    Check 'the photo is named' (Test-Says $b.Id)
    Check 'the others are not named' (-not (Test-Says $a.Id) -and -not (Test-Says $c.Id))
    Check 'the others are copied' ((Test-Good $a $a.Copy) -and (Test-Good $c $c.Copy))
    Check 'the dump is kept' ((Get-DumpCount) -eq 1)
    Check 'it is called unreadable' (Test-Says 'cannot be read')
    Check 'the good copy is named' (Test-Says $good)
    Invoke-Backup
    Check-Passed
}

Case 'B5b a failing drive fails the whole backup' {
    $null = New-Photo
    Set-Fault 'drive'
    Invoke-Backup
    Check-Failed
    Check 'there is no dump' ((Get-DumpCount) -eq 0)
    Check 'the original is not blamed' (-not (Test-Says 'is damaged'))
}

# "Family photos" in Vietnamese. These files are ASCII, because Windows PowerShell reads them so
$vietnamese = [string][char]0x1EA2 + 'nh gia ' + [char]0x0111 + [char]0x00EC + 'nh'

Case 'B6a backup of a photo folder with Vietnamese letters' {
    Set-PhotoFolder (Join-Path (Split-Path $script:photo) $vietnamese)
    $a = New-Photo
    Invoke-Backup
    Check-Passed
    Check 'the photo is copied' (Test-Good $a $a.Copy)
}

Case 'B6b a release creates a photo folder with Vietnamese letters' {
    $root = Split-Path $script:photo
    Remove-Item $script:photo -Recurse
    Set-PhotoFolder (Join-Path $root $vietnamese)
    Invoke-Release
    Check 'it is released' ($script:code -eq 0)
    Check 'the right folder exists' (Test-Path -LiteralPath $script:photo)
    Check 'there is no other folder' (@(Get-ChildItem -LiteralPath $root -Directory).Count -eq 2)
}

Case 'B7 leftovers of interrupted runs are deleted, and nothing else' {
    $null = New-Photo
    $stage = "$script:drive\photos\.copy-$([guid]::NewGuid().ToString('N'))"
    $other = "$script:drive\photos\.copy-mine"
    foreach ($folder in $stage, $other) {
        [IO.Directory]::CreateDirectory($folder) | Out-Null
        [IO.File]::WriteAllText("$folder\x.jpg", 'x')
    }
    $partial = "$script:drive\family-memories-20261201-000000.dump.partial"
    $notes = "$script:drive\notes.partial"
    foreach ($file in $partial, $notes) { [IO.File]::WriteAllText($file, 'x') }
    Invoke-Backup
    Check-Passed
    Check 'the leftovers are gone' (-not (Test-Path $stage) -and -not (Test-Path $partial))
    Check 'the others stay' ((Test-Path "$other\x.jpg") -and (Test-Path $notes))
}

Case 'R1 the first release has no table and no folder' {
    Sql 'DROP TABLE photos'
    Remove-Item $script:photo -Recurse
    Invoke-Release
    Check 'it is released' ($script:code -eq 0)
    Check 'the folder is made' (Test-Path $script:photo)
    Check 'there is a dump' ((Get-DumpCount) -eq 1)
}

Case 'R2 ordinary copies, then a photo deleted on the site, then erased' {
    $a = New-Photo
    $b = New-Photo
    Invoke-Backup
    Check-Passed
    Check 'both are copied' ((Test-Good $a $a.Copy) -and (Test-Good $b $b.Copy))
    $null = Add-Copy $a 'deleted\20200101'
    Sql "DELETE FROM photos WHERE id = '$($b.Id)'"
    Remove-Item $b.File
    Invoke-Backup
    Check-Passed
    Check 'the deleted photo is archived' ((Get-Archived $b) -eq 1)
    Check 'the other stays' (Test-Good $a $a.Copy)
    Check 'the old archive is erased' ((Get-Archived $a) -eq 0)
}

Case 'R3 a lost original fails every backup, until it is copied back' {
    $a = New-Photo
    Invoke-Backup
    Remove-Item $a.File
    1..3 | ForEach-Object {
        Invoke-Backup
        Check-Failed
        Check 'the copy stays and is named' ((Test-Good $a $a.Copy) -and (Test-Says $a.Copy))
    }
    Check 'the dumps are kept' ((Get-DumpCount) -eq 4)
    Copy-Item $a.Copy $a.File
    Invoke-Backup
    Check-Passed
}

Case 'R4 a photo deleted during the backup' {
    $a = New-Photo
    $b = New-Photo
    [IO.File]::WriteAllText("$bin\victim.txt", $b.File)
    Set-Fault "sql DELETE FROM photos WHERE id = '$($b.Id)'"
    Invoke-Backup
    Check-Passed
    Check 'the other is copied' (Test-Good $a $a.Copy)
    Check 'there is a warning' (Test-Says 'was deleted during the backup')
}

Case 'R5 a photo uploaded during the backup' {
    $null = New-Photo
    $new = New-Photo -NoRow
    Set-Fault "sql $(Get-InsertSql $new)"
    Invoke-Backup
    Check-Passed
    Check 'it is not copied yet' (-not (Test-Path $new.Copy))
    Invoke-Backup
    Check-Passed
    Check 'the next backup copies it' (Test-Good $new $new.Copy)
}

Case 'R6 an empty or missing photo folder' {
    $a = New-Photo
    Invoke-Backup
    Remove-Item "$script:photo\originals" -Recurse
    Invoke-Backup
    Check-Failed
    Check 'the copy stays when the folder is empty' (Test-Good $a $a.Copy)
    Remove-Item $script:photo -Recurse
    Invoke-Backup
    Check-Failed
    Check 'the copy stays when the folder is missing' (Test-Good $a $a.Copy)
    Invoke-Release
    Check 'a release stops' ($script:code -ne 0)
    Check 'a release does not create the folder' (-not (Test-Path $script:photo))
}

Case 'R7 an older copy with the wrong size' {
    $a = New-Photo
    Invoke-Backup
    [IO.File]::WriteAllText($a.Copy, 'short')
    Invoke-Backup
    Check-Failed
    Check 'the copy is named' ((Test-Says 'wrong size') -and (Test-Says $a.Copy))
    Remove-Item $a.Copy
    Invoke-Backup
    Check-Passed
}

Case 'G of 60 missing photos, 50 are named' {
    $all = 1..60 | ForEach-Object { New-Photo }
    Invoke-Backup
    Check-Passed
    Remove-Item "$script:photo\originals\2026" -Recurse
    Invoke-Backup
    Check-Failed
    Check 'the list is cut off' (Test-Says 'And 10 more')
    Check 'the copies stay' (@($all | Where-Object { -not (Test-Good $_ $_.Copy) }).Count -eq 0)
}
