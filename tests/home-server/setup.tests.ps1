# cloud-backup.ps1 -Setup (T6-205), and starting the copy from backup.ps1 and release.ps1 (T6-206, SPEC-006 plan
# section 5). U: setup; P: starting the copy.

$clientId = '123456789012-invented.apps.googleusercontent.com'

# A server before its setup: the secrets of init-secrets.ps1, but no access to Google Drive
function Remove-Access {
    Remove-Item "$bin\secrets\rclone.conf", "$bin\secrets\ping-cloud"
    [IO.File]::WriteAllText("$bin\secrets\ping-backup", 'https://invented-ping/backup')
    $script:cloud = ''
}

# The folders that the setup made in the Google Drive of the test
function Get-BackupFolders {
    @(Get-ChildItem -LiteralPath ([IO.File]::ReadAllText("$bin\cloud-root.txt")) -Directory)
}

# -Filter 'rclone.conf.*' would also find rclone.conf
function Test-NoLeftover { @(Get-ChildItem "$bin\secrets" | Where-Object Name -like 'rclone.conf.?*').Count -eq 0 }

function Get-SignIns { @([IO.File]::ReadAllLines("$bin\sign-ins.txt")) }

function Check-NoSecret {
    foreach ($secret in 'invented-secret', 'invented-token', 'invented-id', 'invented-ping') {
        Check "it does not say $secret" (-not (Test-Says $secret))
    }
}

Case 'U1 the setup signs in with drive.file, and makes the folder, its marker and the secrets' {
    Remove-Access
    Invoke-Setup @($clientId, 'invented-secret', 'https://invented-ping/cloud')
    Check 'it succeeds' ($script:code -eq 0)
    Check 'it signs in once, with drive.file only' ((@(Get-SignIns) -join '|') -eq "$clientId drive.file")
    $folders = @(Get-BackupFolders)
    Check 'it makes one folder with its marker' (
        $folders.Count -eq 1 -and (Test-Path "$($folders[0].FullName)\family-memories-backup"))
    $access = [IO.File]::ReadAllText("$bin\secrets\rclone.conf")
    Check 'the access names the folder' ($access -match "(?m)^root_folder_id = invented-id-$($folders[0].Name)$")
    Check 'the ping is saved' ([IO.File]::ReadAllText("$bin\secrets\ping-cloud") -eq 'https://invented-ping/cloud')
    foreach ($name in 'rclone.conf', 'ping-cloud') {
        $rules = @((Get-Acl "$bin\secrets\$name").Access)
        $own = @($rules | Where-Object { -not $_.IsInherited })
        Check "$name is protected like the folder secrets" ($rules.Count -gt 0 -and $own.Count -eq 0)
    }
    Check 'nothing else is left' ((Test-NoLeftover))
    Check-NoSecret
    # T6-302 review, M4: without a browser, the link is the only way to sign in
    Check 'it shows the sign-in link' (Test-Says 'http://127.0.0.1:53682/auth?state=invented-state')

    $script:cloud = $folders[0].FullName
    $a = New-Photo
    Invoke-Backup
    Invoke-Cloud
    Check-Copied
    Check 'the copy goes to the folder' (Test-Good $a (Get-CloudPhoto $a))
}

Case 'U2 a second setup renews the sign-in and keeps the same folder' {
    Remove-Access
    Invoke-Setup @($clientId, 'invented-secret', 'https://invented-ping/cloud')
    $script:cloud = (Get-BackupFolders)[0].FullName
    $a = New-Photo
    Invoke-Backup
    Invoke-Cloud
    Check-Copied
    Invoke-Setup @('', '', '')
    Check 'it succeeds' ($script:code -eq 0)
    $twice = @("$clientId drive.file") * 2 -join '|'
    Check 'it signs in again with the same client' ((@(Get-SignIns) -join '|') -eq $twice)
    $access = [IO.File]::ReadAllText("$bin\secrets\rclone.conf")
    Check 'the sign-in is new' ($access -match 'invented-token-2' -and $access -notmatch 'invented-token-1')
    Check 'the client secret is kept' ($access -match '(?m)^client_secret = invented-secret$')
    Check 'the ping is kept' ([IO.File]::ReadAllText("$bin\secrets\ping-cloud") -eq 'https://invented-ping/cloud')
    Check 'there is still one folder' (@(Get-BackupFolders).Count -eq 1)
    Check-NoSecret
    $b = New-Photo
    Invoke-Backup
    Invoke-Cloud
    Check-Copied
    Check 'the copy continues in the same folder' (
        (Test-Good $a (Get-CloudPhoto $a)) -and (Test-Good $b (Get-CloudPhoto $b)) -and (Get-UploadCount) -eq 2)
}

Case 'U3 a cancelled sign-in leaves nothing half-made' {
    Remove-Access
    Set-CloudFault 'cancel'
    Invoke-Setup @($clientId, 'invented-secret', 'https://invented-ping/cloud')
    Check 'it fails' ($script:code -ne 0)
    Check 'there is no access, ping or folder' (
        -not (Test-Path "$bin\secrets\rclone.conf") -and -not (Test-Path "$bin\secrets\ping-cloud") -and
        @(Get-BackupFolders).Count -eq 0 -and (Test-NoLeftover))
    Check-NoSecret

    Invoke-Setup @($clientId, 'invented-secret', 'https://invented-ping/cloud')
    $before = [IO.File]::ReadAllText("$bin\secrets\rclone.conf")
    Set-CloudFault 'cancel'
    Invoke-Setup @('', '', 'https://invented-ping/other')
    Check 'a cancelled second setup fails' ($script:code -ne 0)
    Check 'it changes nothing' (
        [IO.File]::ReadAllText("$bin\secrets\rclone.conf") -ceq $before -and
        [IO.File]::ReadAllText("$bin\secrets\ping-cloud") -eq 'https://invented-ping/cloud')
}

Case 'U4 the setup refuses what would not work' {
    Remove-Access
    foreach ($wrong in @(
            @('not-a-client', 'invented-secret', 'https://invented-ping/cloud'),
            @($clientId, '', 'https://invented-ping/cloud'),
            @($clientId, 'invented-secret', 'http://invented-ping/cloud'),
            @($clientId, 'invented-secret', 'https://invented-ping/backup'))) {
        Invoke-Setup $wrong
        Check "it refuses: $($wrong -join ' ')" ($script:code -ne 0 -and @(Get-SignIns).Count -eq 0)
    }
    Invoke-Setup @($clientId, 'invented-secret', 'https://invented-ping/cloud')
    $folder = (Get-BackupFolders)[0].FullName
    $before = [IO.File]::ReadAllText("$bin\secrets\rclone.conf")
    Remove-Item "$folder\family-memories-backup"
    Invoke-Setup @('', '', '')
    Check 'a folder without its marker is not used again' ($script:code -ne 0 -and (Test-Says 'marker'))
    Check 'no temporary access is left' (Test-NoLeftover)
    Check 'nor replaced' (
        @(Get-BackupFolders).Count -eq 1 -and [IO.File]::ReadAllText("$bin\secrets\rclone.conf") -ceq $before)
    Rename-Item "$bin\secrets" 'kept'
    Invoke-Setup @($clientId, 'invented-secret', 'https://invented-ping/cloud')
    Check 'a server without secrets is refused' ($script:code -ne 0 -and (Test-Says 'init-secrets.ps1'))
    Rename-Item "$bin\kept" 'secrets'
}

Case 'P1 a backup starts the copy, and -NoCloudCopy leaves it out' {
    $a = New-Photo
    Invoke-Backup -WithCopy
    Check 'both succeed' ($script:code -eq 0 -and ((Get-Pings) -replace '\s+', ' ') -eq 'ping-backup ping-cloud')
    Check 'the photo is copied' (Test-Good $a (Get-CloudPhoto $a))
    $null = New-Photo
    Invoke-Backup
    Check-Passed
    Check 'nothing is uploaded' ((Get-UploadCount) -eq 0)
}

Case 'P2 a failed copy leaves the backup valid, and says so' {
    $null = New-Photo
    Set-CloudFault 'error no such host'
    Invoke-Backup -WithCopy
    Check 'the backup succeeds' ($script:code -eq 0 -and (Get-DumpCount) -eq 1)
    Check 'the copy alerts' (((Get-Pings) -replace '\s+', ' ') -eq 'ping-backup ping-cloud/fail')
    Check 'it says so' ((Test-Says 'backup on the external drive is good') -and (Test-Says 'no connection'))
    Invoke-Cloud
    Check-Copied
}

Case 'P3 a release starts the copy at its end, and a failed copy is only a warning' {
    $a = New-Photo
    Invoke-Release
    Check 'it is released' ($script:code -eq 0 -and (Test-Says 'Released'))
    Check 'the copy comes last' ($script:out.LastIndexOf('Released') -lt $script:out.LastIndexOf('Compare'))
    Check 'the photo is copied' (Test-Good $a (Get-CloudPhoto $a))
    Check 'the backup itself does not copy' (((Get-Pings) -replace '\s+', ' ') -eq 'ping-backup ping-cloud')
    Set-CloudFault 'error no such host'
    Invoke-Release
    Check 'a failed copy does not stop it' ($script:code -eq 0 -and (Test-Says 'Released'))
    Check 'it warns' (Test-Says 'backup on the external drive is good')
}

Case 'P4 a release that fails after its backup still starts the copy, and one that fails before does not' {
    $a = New-Photo
    Invoke-Release -WithPublicCheck
    Check 'the release fails' ($script:code -ne 0 -and (Test-Says 'Check the public address'))
    Check 'the copy runs' ((Get-Pings) -match 'ping-cloud$' -and (Test-Good $a (Get-CloudPhoto $a)))
    Remove-Item $a.File
    Invoke-Release
    Check 'a release whose backup fails stops' ($script:code -ne 0)
    Check 'and copies nothing' ((Get-Pings) -notmatch 'ping-cloud')
}

Case 'P5 without setup, a backup and a release only warn' {
    $null = New-Photo
    Remove-Access
    Invoke-Backup -WithCopy
    Check 'the backup succeeds' ($script:code -eq 0 -and (Get-Pings) -eq 'ping-backup')
    Check 'it warns' (Test-Says 'not set up')
    Invoke-Release
    Check 'the release succeeds' ($script:code -eq 0 -and (Test-Says 'Released') -and (Test-Says 'not set up'))
}
