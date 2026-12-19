# cloud-backup.ps1 (SPEC-006 plan, section 4), with a local folder in place of Google Drive. C: copy and compare;
# K: what is kept and removed, and the free space.

function Get-CloudPhoto($Photo) { "$script:cloud\photos\$($Photo.Rel)" }
function Get-CloudDumpCount { @(Get-CloudFiles | Where-Object { $_ -like 'family-memories-*.dump' }).Count }

# Dumps of earlier days, in the folder of the drive or of Google Drive
function Add-Dumps([string]$Folder, [string]$Month, [int]$Count) {
    1..$Count | ForEach-Object {
        [IO.File]::WriteAllText(("$Folder\family-memories-$Month{0:00}-000000.dump" -f $_), "invented dump $Month $_")
    }
}

# A photo that only Google Drive still has
function Add-CloudPhoto($Photo) {
    $path = Get-CloudPhoto $Photo
    [IO.Directory]::CreateDirectory((Split-Path $path)) | Out-Null
    [IO.File]::WriteAllText($path, "invented photo $($Photo.Id)")
    return $path
}

# A photo that the site, its database and the drive no longer have
function New-ExpiredPhoto {
    $photo = New-Photo -NoRow
    Remove-Item $photo.File
    Add-CloudPhoto $photo
}

Case 'C1 the first copy has the photos and dumps only, and the second uploads nothing' {
    $a = New-Photo
    $b = New-Photo
    Add-Dumps $script:drive '202611' 2
    Invoke-Backup
    Sql "DELETE FROM photos WHERE id = '$($b.Id)'"
    Remove-Item $b.File
    Invoke-Backup
    Check-Passed
    foreach ($name in 'secrets\rclone.conf', 'notes.txt', 'photos\notes.jpg', 'photos\originals\2026\12\holiday.jpg',
        "photos\originals\2026\12\$($a.Id).jpg.damaged-1", "mine\2026\12\$($a.Id).jpg",
        'family-memories-20261102-000000.dump.partial', 'mine\family-memories-20261103-000000.dump') {
        [IO.Directory]::CreateDirectory((Split-Path "$script:drive\$name")) | Out-Null
        [IO.File]::WriteAllText("$script:drive\$name", 'not a backup')
    }

    Invoke-Cloud
    Check-Copied
    $dumps = Get-ChildItem -LiteralPath $script:drive -Filter '*.dump' | ForEach-Object Name
    $expected = @($dumps) + 'family-memories-backup' +
        @($a, $b | ForEach-Object { "photos/$($_.Rel.Replace('\', '/'))" }) | Sort-Object
    Check 'Google Drive has exactly the dumps, the photos and the marker' (
        ((Get-CloudFiles | Sort-Object) -join "`n") -eq ($expected -join "`n"))
    Check 'the photos are good' ((Test-Good $a (Get-CloudPhoto $a)) -and (Test-Good $b (Get-CloudPhoto $b)))
    $order = (Get-Uploads | ForEach-Object { if ($_ -like '*.dump') { 'd' } else { 'p' } }) -join ''
    Check 'the photos come before the dumps' ($order -eq 'ppdddd')

    Invoke-Cloud
    Check-Copied
    Check 'nothing is uploaded again' ((Get-UploadCount) -eq 0)
    $c = New-Photo
    Invoke-Backup
    Invoke-Cloud
    Check-Copied
    Check 'only the new photo and dump are uploaded' ((Get-UploadCount) -eq 2 -and (Test-Good $c (Get-CloudPhoto $c)))
}

Case 'C2 an interrupted copy continues' {
    $small = New-Photo
    $large = New-Photo -Padding 20MB
    Invoke-Backup
    Set-CloudFault 'interrupt'
    Invoke-Cloud
    Check-NotCopied
    Check 'the small photo is there' (Test-Good $small (Get-CloudPhoto $small))
    Check 'no part of the large one is there' (-not (Test-Path (Get-CloudPhoto $large)))
    Check 'the dump waits for its photos' ((Get-CloudDumpCount) -eq 0)
    Invoke-Cloud
    Check-Copied
    Check 'only the rest is uploaded' ((Get-UploadCount) -eq 2 -and -not ((Get-Uploads) -match $small.Id))
    Check 'the large photo is there' (Test-Good $large (Get-CloudPhoto $large))
}

Case 'C3 a file altered on the way, or missing, is found' {
    $a = New-Photo
    $b = New-Photo
    $old = New-Photo -NoRow
    Remove-Item $old.File
    Invoke-Backup
    Set-CloudFault "damage photos/$($a.Rel)"
    Invoke-Cloud
    Check-NotCopied
    Check 'the altered photo is named' (Test-Says "Photo $($a.Id)")
    Check 'the other is not' (-not (Test-Says $b.Id))
    Remove-Item (Get-CloudPhoto $a)
    Set-CloudFault "lose photos/$($b.Rel)"
    Invoke-Cloud
    Check-NotCopied
    Check 'the missing photo is named' (Test-Says "Photo $($b.Id)")
    Check 'the other is not' (-not (Test-Says $a.Id))
    # It is not in the list of the last backup, so it is compared with the drive
    $null = Add-Copy $old 'deleted\20261201'
    Set-CloudFault "damage photos/$($old.Rel)"
    Invoke-Cloud
    Check-NotCopied
    Check 'the altered deleted photo is named' (Test-Says "Photo $($old.Id)")
}

Case 'C4 a file without a checksum is downloaded and compared' {
    $a = New-Photo
    $b = New-Photo
    Invoke-Backup
    Set-CloudFault 'no-checksum'
    Invoke-Cloud
    Check-Copied
    Set-CloudFault "no-checksum photos/$($a.Rel)"
    Invoke-Cloud
    Check-NotCopied
    Check 'only the altered photo is named' ((Test-Says "Photo $($a.Id)") -and -not (Test-Says $b.Id))
}

Case 'C5 an altered original does not replace the good one' {
    $a = New-Photo
    $b = New-Photo
    Invoke-Backup
    Invoke-Cloud
    Check-Copied
    [IO.File]::WriteAllText($a.Copy, ('x' * $a.Bytes))
    Invoke-Cloud
    Check-NotCopied
    Check 'it is named' (Test-Says "Photo $($a.Id)")
    Check 'the other is not' (-not (Test-Says $b.Id))
    Check 'Google Drive keeps the good one' (Test-Good $a (Get-CloudPhoto $a))
}

Case 'C6 an altered original that Google Drive does not have yet does not count' {
    $a = New-Photo
    Invoke-Backup
    [IO.File]::WriteAllText($a.Copy, ('x' * $a.Bytes))
    Invoke-Cloud
    Check-NotCopied
    Check 'it is named' (Test-Says "Photo $($a.Id)")
}

Case 'C7 the copy stops before uploading anything' {
    $null = New-Photo
    Invoke-Backup
    function Check-Stopped([string]$Message) {
        Invoke-Cloud
        Check-NotCopied
        Check "it says: $Message" (Test-Says $Message)
        Check 'nothing is uploaded' ((Get-UploadCount) -eq 0)
    }
    $marker = "$script:cloud\family-memories-backup"
    Remove-Item $marker
    Check-Stopped 'marker'
    [IO.File]::WriteAllText($marker, '')

    Add-Dumps $script:drive '209901' 1
    Check-Stopped 'did not fully succeed'
    Remove-Item "$script:drive\*20990101*"

    $lock = [IO.File]::Open("$script:drive\.cloud.lock", 'OpenOrCreate', 'ReadWrite', 'None')
    try { Check-Stopped 'another copy' } finally { $lock.Dispose() }

    [IO.File]::WriteAllText("$bin\.env", "FM_CLOUD_UPLOAD_LIMIT=fast`n")
    Check-Stopped 'FM_CLOUD_UPLOAD_LIMIT'
    [IO.File]::WriteAllText("$bin\.env", "FM_CLOUD_UPLOAD_LIMIT=2.5M`n")

    $last = [IO.File]::ReadAllText("$script:drive\last-backup.json")
    foreach ($wrong in '', '{}', '{"dump":', $last.Replace('"path":"', '"path":"../')) {
        [IO.File]::WriteAllText("$script:drive\last-backup.json", $wrong)
        Check-Stopped 'last-backup.json'
    }
    Remove-Item "$script:drive\last-backup.json"
    Check-Stopped 'last-backup.json'
    [IO.File]::WriteAllText("$script:drive\last-backup.json", $last)

    $dump = (Get-ChildItem -LiteralPath $script:drive -Filter '*.dump').FullName
    $bytes = [IO.File]::ReadAllBytes($dump)
    [IO.File]::WriteAllText($dump, 'damaged')
    Check-Stopped 'damaged'
    [IO.File]::WriteAllBytes($dump, $bytes)

    Rename-Item "$bin\secrets\rclone.conf" 'kept.conf'
    Invoke-Cloud
    # A new server is released before its setup, so its backups must not alert
    Check 'without setup it stops without a ping' (
        $script:code -ne 0 -and (Test-Says 'not set up') -and (Get-Pings) -eq '' -and (Get-UploadCount) -eq 0)
    Rename-Item "$bin\secrets\kept.conf" 'rclone.conf'
    Invoke-Cloud
    Check-Copied
}

Case 'C8 a backup can run during a copy' {
    $a = New-Photo
    Invoke-Backup
    $b = New-Photo
    $expired = New-ExpiredPhoto
    Set-CloudFault "backup $script:drive"
    Invoke-Cloud
    Check 'both succeed' ($script:code -eq 0 -and ((Get-Pings) -replace '\s+', ' ') -eq 'ping-backup ping-cloud')
    Check 'the new dump waits for its photos' ((Get-CloudDumpCount) -eq 1 -and -not (Test-Path (Get-CloudPhoto $b)))
    Check 'nothing is removed' ((Test-Path $expired) -and (Test-Says 'Nothing was removed'))
    Invoke-Cloud
    Check-Copied
    Check 'the next copy has them' ((Get-CloudDumpCount) -eq 2 -and (Test-Good $b (Get-CloudPhoto $b)))
    Check 'the next copy removes' (-not (Test-Path $expired))
}

Case 'C9 paths with spaces and Vietnamese letters' {
    $root = Split-Path $script:drive
    $script:drive = Join-Path $root "$vietnamese 1"
    New-Cloud (Join-Path $root "$vietnamese 2")
    $a = New-Photo
    $b = New-Photo -NoRow
    Remove-Item $b.File
    $null = Add-Copy $b 'deleted\20991231'
    Invoke-Backup
    [IO.File]::WriteAllText("$script:cloud\$vietnamese.txt", 'mine')
    Invoke-Cloud
    Check-Copied
    Check 'both photos are copied' ((Test-Good $a (Get-CloudPhoto $a)) -and (Test-Good $b (Get-CloudPhoto $b)))
    Check 'the dump is copied' ((Get-CloudDumpCount) -eq 1)
}

Case 'C10 messages have the reason, but no secret' {
    $null = New-Photo
    Invoke-Backup
    $errors = [ordered]@{
        'Failed to copy: invalid_grant: Token has been expired or revoked. client_id=private-id' = 'sign-in'
        'googleapi: Error 403: storageQuotaExceeded private-id'                                  = 'is full'
        'Get "https://www.googleapis.com/drive/v3/private-id": dial tcp: no such host'           = 'connection'
        'googleapi: Error 404: File not found: private-id., notFound'                            = 'rclone failed'
    }
    foreach ($message in $errors.Keys) {
        Set-CloudFault "error $message"
        Invoke-Cloud
        Check-NotCopied
        Check "it says: $($errors[$message])" (Test-Says $errors[$message])
        Check 'nothing private is said' (-not (Test-Says 'private-id') -and -not (Test-Says 'invented-token'))
    }
    Set-CloudFault 'garbled'
    Invoke-Cloud
    Check-NotCopied
    Check 'a list that cannot be read is said in our words' (
        (Test-Says 'could not be read') -and -not (Test-Says 'invented-id'))
    $logs = @(Get-ChildItem ([IO.Path]::GetTempPath()) -Filter 'fm-cloud-*')
    Check 'no temporary file is left' ($logs.Count -eq 0)
}

Case 'C11 two copies never run together' {
    $null = New-Photo
    Invoke-Backup
    Set-CloudFault "again $script:drive"
    Invoke-Cloud
    Check 'the second fails and the first succeeds' (
        $script:code -eq 0 -and ((Get-Pings) -replace '\s+', ' ') -eq 'ping-cloud/fail ping-cloud')
}

# T6-302 review, S1: a run that stops after uploading, before comparing, must not leave files that are never compared
Case 'C12 a file uploaded by a copy that stopped is compared by the next one' {
    $null = New-Photo
    $old = New-Photo -NoRow
    Remove-Item $old.File
    $copy = Add-Copy $old 'deleted\20261201'
    Add-Dumps $script:drive '202611' 1
    Invoke-Backup
    Check-Passed
    Set-CloudFault "damage photos/$($old.Rel)"
    # The older dump cannot be read, so the copy stops after the photos
    $held = [IO.File]::Open("$script:drive\family-memories-20261101-000000.dump", 'Open', 'Read', 'None')
    try { Invoke-Cloud } finally { $held.Dispose() }
    Check-NotCopied
    Check 'it stops at the dumps' (Test-Says 'could not be copied')
    Check 'the photo is altered in Google Drive' (-not (Test-Good $old (Get-CloudPhoto $old)))
    Invoke-Cloud
    Check-NotCopied
    Check 'the altered photo is named' (Test-Says "Photo $($old.Id)")
    Check 'it does not say which copy to delete' (-not (Test-Says 'Delete it in Google Drive'))

    # A file on the drive that changes later, with the same size and date, is found too
    Remove-Item (Get-CloudPhoto $old)
    Invoke-Cloud
    Check-Copied
    $date = [IO.File]::GetLastWriteTimeUtc($copy)
    [IO.File]::WriteAllText($copy, "invented photo $($old.Id)".ToUpper())
    [IO.File]::SetLastWriteTimeUtc($copy, $date)
    Invoke-Cloud
    Check-NotCopied
    Check 'the photo altered on the drive is named' (Test-Says "Photo $($old.Id)")
    Check 'Google Drive keeps the good one' (Test-Good $old (Get-CloudPhoto $old))
}

Case 'K1 only dumps past the newest 30 and photos the drive no longer has are removed' {
    $a = New-Photo
    $archived = New-Photo -NoRow
    Remove-Item $archived.File
    $null = Add-Copy $archived 'deleted\20261201'
    Add-Dumps $script:cloud '202610' 3
    Add-Dumps $script:drive '202611' 29
    $expired = New-ExpiredPhoto
    foreach ($name in 'mine.txt', 'photos\mine.jpg', 'photos\2026\12\mine.jpg', 'family-memories-old.dump',
        'mine\family-memories-20200101-000000.dump', "mine\2026\12\$($a.Id).jpg") {
        [IO.Directory]::CreateDirectory((Split-Path "$script:cloud\$name")) | Out-Null
        [IO.File]::WriteAllText("$script:cloud\$name", 'mine')
    }
    Invoke-Backup
    Check-Passed
    Invoke-Cloud
    Check-Copied
    Check 'the expired photo is removed' (-not (Test-Path $expired))
    Check 'the other photos stay' (
        (Test-Good $a (Get-CloudPhoto $a)) -and (Test-Good $archived (Get-CloudPhoto $archived)))
    $files = Get-CloudFiles
    Check 'the 3 oldest dumps are removed' (@($files -match '^family-memories-202610').Count -eq 0)
    Check 'the newest 30 stay' (@($files -match '^family-memories-\d{8}-\d{6}\.dump$').Count -eq 30)
    Check 'foreign files stay' (@($files -match 'mine|old').Count -eq 6)
    Check 'the marker stays' ($files -contains 'family-memories-backup')
}

Case 'K2 a failed copy removes nothing' {
    $a = New-Photo
    Add-Dumps $script:cloud '202610' 3
    Add-Dumps $script:drive '202611' 29
    $expired = New-ExpiredPhoto
    Invoke-Backup
    foreach ($fault in "damage photos/$($a.Rel)", 'error no such host') {
        Set-CloudFault $fault
        Invoke-Cloud
        Check-NotCopied
        Check 'nothing is removed' ((Test-Path $expired) -and @((Get-CloudFiles) -match '-202610').Count -eq 3)
    }
}

Case 'K3 a new drive removes nothing until it has 30 backups' {
    $null = New-Photo
    Add-Dumps $script:cloud '202610' 30
    $expired = New-ExpiredPhoto
    Invoke-Backup
    Invoke-Cloud
    Check-Copied
    Check 'it says so' (Test-Says 'Nothing was removed')
    Check 'nothing is removed' ((Test-Path $expired) -and (Get-CloudDumpCount) -eq 31)
    Add-Dumps $script:drive '202611' 28
    Invoke-Cloud
    Check-Copied
    Check 'with 29 backups nothing is removed' ((Test-Path $expired) -and (Get-CloudDumpCount) -eq 59)
    Invoke-Backup
    Invoke-Cloud
    Check-Copied
    Check 'with 30 backups it starts again' (-not (Test-Path $expired) -and (Get-CloudDumpCount) -eq 30)
}

Case 'K4 an empty, wrong or missing backup folder removes nothing' {
    $a = New-Photo
    $b = New-Photo
    Invoke-Backup
    Invoke-Cloud
    Check-Copied
    $before = (Get-CloudFiles) -join "`n"
    function Check-Kept([string]$Folder, [string]$What) {
        Invoke-Cloud $Folder
        Check-NotCopied
        Check "nothing is removed: $What" (((Get-CloudFiles) -join "`n") -eq $before)
    }
    $root = Split-Path $script:drive
    [IO.Directory]::CreateDirectory("$root\empty") | Out-Null
    Check-Kept "$root\empty" 'an empty folder'
    Check-Kept "$root\missing" 'a missing folder'
    Check 'the missing folder is not made' (-not (Test-Path "$root\missing"))
    Check-Kept "$script:drive\photos" 'a wrong folder'
    Remove-Item $a.Copy
    Check-Kept $script:drive 'one photo is gone'
    Check 'it is named' ((Test-Says $a.Id) -and -not (Test-Says $b.Id))
    Remove-Item "$script:drive\photos\originals\2026" -Recurse
    Check-Kept $script:drive 'no photos'
    Remove-Item "$script:drive\photos\originals" -Recurse
    Check-Kept $script:drive 'no originals folder'
    Remove-Item "$script:drive\photos" -Recurse
    Check-Kept $script:drive 'no photos folder'
}

Case 'K5 less than 100 GB free fails, and the copy is kept' {
    $a = New-Photo
    Invoke-Backup
    Set-CloudFault "space $(100GB - 1)"
    Invoke-Cloud
    Check-NotCopied
    Check 'it says so' (Test-Says 'less than 100 GB')
    Check 'the copy is complete' ((Test-Good $a (Get-CloudPhoto $a)) -and (Get-CloudDumpCount) -eq 1)
    Set-CloudFault "space $(100GB)"
    Invoke-Cloud
    Check-Copied
}

# T6-302 review, M1: Google Drive allows two files with the same name
Case 'K6 a dump that Google Drive has twice does not cost another one' {
    $null = New-Photo
    Add-Dumps $script:drive '202611' 29
    Add-Dumps $script:cloud '202610' 1
    Invoke-Backup
    Invoke-Cloud
    Check-Copied
    $newest = (Get-ChildItem -LiteralPath $script:drive -Filter '*.dump' | Sort-Object Name)[-1].Name
    Add-Dumps $script:cloud '202609' 1
    Set-CloudFault "duplicate $newest"
    Invoke-Cloud
    Check-Copied
    $files = Get-CloudFiles
    Check 'the dump past the newest 30 is removed' (-not ($files -contains 'family-memories-20260901-000000.dump'))
    Check 'the 30 that the drive has stay' ((Get-CloudDumpCount) -eq 30)
}

# T6-302 review, M2: a dump with a wrong date stops all removal, so the message names it
Case 'K7 a later dump that only Google Drive has is named' {
    $null = New-Photo
    Invoke-Backup
    Add-Dumps $script:cloud '209901' 1
    Invoke-Cloud
    Check-Copied
    Check 'it names the dump' (
        (Test-Says 'Nothing was removed') -and (Test-Says 'family-memories-20990101-000000.dump'))
}
