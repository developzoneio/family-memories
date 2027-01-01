# Home Server Runbook

> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-10 (stated in session, issue #60); v1.0.1 matches the scripts (issue #65); **v1.1.0 approved 2026-12-11** (issue #77); **v1.2.0 approved 2026-12-13** (issue #66); v1.2.1 approved by merging the pull request of issue #78; v1.3.0 approved by merging pull request #90 (no encryption); v1.4.0 approved by merging pull request #91 (manual backup); v1.4.1 is approved by merging its pull request (issue #67); v1.4.2 approved with SPEC-005, 2026-12-14; v1.5.0 approved 2026-12-15 (issue #102); v1.6.0 approved 2026-12-16 (issue #103); v1.7.0 approved 2026-12-17 (issue #103); v1.7.1 approved with SPEC-006, 2026-12-17; **v1.8.0 approved 2026-12-19** (issue #123); **v1.8.1 approved 2026-12-19** (issue #123, from the review T6-302); **v1.9.0 approved 2026-12-19** (issue #116); **v1.10.0 approved 2026-12-19** (issue #138); v1.10.1 is approved by merging its pull request (issue #124)  
> **Implements:** [SPEC-003](../specs/003-home-server-deployment/spec.md) FR-301, FR-302, FR-304, FR-305, FR-315 and its
> [plan](../specs/003-home-server-deployment/plan.md); [SPEC-004](../specs/004-family-access/spec.md) FR-401, NFR-410;
> [SPEC-006](../specs/006-google-drive-backup/spec.md) FR-610, FR-611, NFR-601 … NFR-604 and its
> [plan](../specs/006-google-drive-backup/plan.md) §6, §7  
> **Last updated:** 2027-01-01

Sets up the Family Memories server, releases a version, copies the backup to Google Drive, and restores the database and
photo originals. Its scripts are in
[`infra/home-server/`](../../infra/home-server/).

- Follow the steps in order, on the server. Commands run in **PowerShell**, opened normally unless a step says
  **as administrator**. It is included in Windows. Do not use **PowerShell ISE**: it turns Docker's progress messages
  into errors, and `release.ps1` stops at `Download`.
- Steps 1 to 9 and the restore of Section 5 were run on the server (issue #66), and every label in them was confirmed
  there. The scripts were also tried on a development computer.
- **This repository is public.** Never put a password, a token, the real domain or a screenshot showing one here, in an
  issue or in a pull request.

## 1. Before you start

| You need | Notes |
|---|---|
| The server | Windows 11 Pro, your own account with administrator rights |
| An external drive | Step 4 adds one folder to it; nothing else on it changes |
| A Cloudflare account | It already manages the DNS of the parent domain |
| A password manager | For the Section 1 values |
| A Google account | With enough free space in Google Drive for every original photo and 30 database backups (Step 14) |

`<custom-domain>` is the public address of the site. `<sha>` is the full 40-character SHA of a commit.
`<backup-folder>` is the backup folder of Step 4, for example `E:\FamilyMemoriesBackup`.

## 2. Set up the server

### Step 1 — Prepare Windows

1. Install every Windows update, then restart.
2. **Settings > System > Power**: never sleep while plugged in.
3. **Settings > Windows Update > Advanced options > Active hours**: cover the hours the family uses the site.
4. Confirm that the Windows account has a password, and that the screen locks when you leave.

### Step 2 — Install Docker Desktop

1. Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) with the **WSL 2** option. It is free for
   personal use.
2. Start it. In **Settings > General**, leave **Start Docker Desktop when you sign in to your computer** **off** to start
   it by hand, or turn it on to save a step. Never enable **Expose daemon on tcp://localhost:2375**.
3. Check that this prints a version and no error:

   ```powershell
   docker version
   ```

### Step 3 — Get the server files

1. Choose a commit of `main` whose CI run is green, including **Publish the image**, and note its `<sha>`.
2. Run this. It downloads the files of that commit into `C:\FamilyMemories`:

   ```powershell
   $sha = Read-Host 'Full commit SHA'
   $zip = "$env:TEMP\family-memories.zip"
   Invoke-WebRequest "https://github.com/developzoneio/family-memories/archive/$sha.zip" -OutFile $zip -UseBasicParsing
   Unblock-File $zip
   Expand-Archive $zip "$env:TEMP\family-memories" -Force
   New-Item -ItemType Directory C:\FamilyMemories -Force | Out-Null
   Copy-Item "$env:TEMP\family-memories\family-memories-$sha\infra\home-server\*" C:\FamilyMemories -Recurse -Force
   Set-ExecutionPolicy RemoteSigned -Scope CurrentUser
   ```

Repeat item 2 whenever a **newer** version changes `infra/home-server/`. It does not touch the secrets or rclone
(Step 14). Never repeat it
for an older version, also not when you roll back: it would bring back an older `backup.ps1`.

### Step 4 — Prepare the backup drive

The drive is **not encrypted** in Milestone 2 (plan OQ-307, decided 2026-12-13): anyone who has the drive can read the
backups. They hold the people's names and the hashes of codes, sessions and the Admin password, which give no access
(SPEC-004 NFR-402). Keep the drive at home. It stays unencrypted when Milestone 4 adds photos
([SPEC-005](../specs/005-photo-upload/spec.md) §6, decided 2026-12-14); real photos wait for the backup in Google
Drive ([SPEC-006](../specs/006-google-drive-backup/spec.md), Step 14) and its restore test (C-16). The drive also holds
the original photos in the backup folder.

**Plug the drive in only for a backup or a release, and unplug it when the copy to Google Drive has ended** (SPEC-006
DEC-607). The server's access to Google Drive can also delete the copies there, so someone who controls the server could
erase both; an unplugged drive is out of reach. To unplug it, use **Safely Remove Hardware and Eject Media** in the
taskbar. If Windows says that the drive is in use, a copy is still running: wait for it.

The drive also holds your own files, so it is **not renamed or reformatted**: the backup writes only into its own
folder. You run the backup by hand, before each release and at least weekly (SPEC-003 FR-314); there is no scheduled
backup task.

1. Create the backup folder:

   ```powershell
   New-Item -ItemType Directory '<backup-folder>' -Force
   ```

2. Pass this folder every time: `backup.ps1 -Destination '<backup-folder>'` and
   `release.ps1 <sha> -BackupDestination '<backup-folder>'`. Without it, the backup looks for a drive labelled
   `FM-BACKUP`, finds none and fails. If Windows gives the drive another letter, use the new path.
3. The backup keeps the newest 30 database dumps. `<backup-folder>\photos\originals` holds the original photos.
   Originals deleted on the site move to `photos\deleted\<yyyyMMdd>` and are kept until their archive day is
   older than the oldest retained dump. An original that is missing without having been deleted on the site is not
   moved: the backup fails instead (Section 4). Both folders preserve the year and month of each original. The site
   rebuilds the WebPs from the originals.

### Step 5 — Create the alerts

1. Create a free account at [Healthchecks.io](https://healthchecks.io) with the email that must receive alerts.
2. Create three checks, and confirm that each has the **email** integration on:

   | Name | Period | Grace time |
   |---|---|---|
   | `site` | 5 minutes | 10 minutes |
   | `backup` | 7 days | 1 day |
   | `cloud` | 7 days | 1 day |

   The `backup` check emails you when no backup was made for 8 days, as a reminder to run one. `cloud` does the same for
   the copy to Google Drive, and emails you at once when a copy fails.
3. Keep the ping addresses of `site` and `backup` for Step 7, and that of `cloud` for Step 14. They are secrets.

### Step 6 — Create the tunnel

The server may already run `cloudflared` for other sites. Leave it as it is, and create a **new** tunnel here: with the
token of an existing tunnel, Cloudflare could send that tunnel's requests to this connector.

In the Cloudflare dashboard:

1. **Networking > Tunnels > Create a tunnel**, name `family-memories`, then **Create Tunnel**.
2. The page shows an install command. **Do not run it.** Copy only the **token**, the long text at its end, into the
   password manager. Anyone who has it can take over the address of the site.
3. Leave this page. The tunnel connects in Step 9.

### Step 7 — Create the secrets

```powershell
C:\FamilyMemories\init-secrets.ps1
```

It asks for `<custom-domain>`, the tunnel token and the two ping addresses, creates the database passwords, and stores
everything in `C:\FamilyMemories\secrets`. From then on, only your account and administrators can open
`C:\FamilyMemories`. What you type for the token and the ping addresses stays hidden. It refuses to overwrite
existing secrets: new database passwords would no longer match the database.

### Step 8 — Prepare the photo folder

By default, the server keeps photos under `C:\FamilyMemories\photos`. To store them on a different disk, add one
line to `C:\FamilyMemories\.env`, keeping the existing settings:

```dotenv
FM_PHOTO_FOLDER='D:/FamilyMemoriesPhotos'
```

Create the chosen folder before the first photo release so you can check its permissions (C-17).
`release.ps1` also creates it if it is missing, but only while the site has no photos. Later, a missing folder stops
the release: check `FM_PHOTO_FOLDER`, and that its disk is connected. If you are moving a folder that already holds
photos, stop the app and copy the existing folder before changing this setting.

### Step 9 — First release

1. Run this. It skips the check of the public address, which does not exist yet, and must end with `Released`:

   ```powershell
   C:\FamilyMemories\release.ps1 <sha> -SkipPublicCheck -BackupDestination '<backup-folder>'
   ```

2. In the Cloudflare dashboard, **Networking > Tunnels > `family-memories`**, confirm that the tunnel is connected.
3. **Routes > Add route > Published application**, then **Add route**:

   | Field | Value |
   |---|---|
   | Subdomain | The first part of `<custom-domain>`. Empty would publish the parent domain itself |
   | Domain | The parent domain |
   | Path | Empty |
   | Service URL | `http://app:8080` |
4. In the DNS page of the parent domain, confirm that a **proxied** record now exists for `<custom-domain>`.
   Change no other record: they belong to other sites.
5. Run `C:\FamilyMemories\release.ps1 <sha> -BackupDestination '<backup-folder>'`, this time with the check. It must end with `Released`. If every attempt
   says `not ready yet` and the name does not resolve, the route of item 3 was not saved.

### Step 10 — Redirect HTTP to HTTPS

In the Cloudflare dashboard, open the parent domain **> Rules > Redirect Rules > Create rule**:

| Field | Value |
|---|---|
| Name | `family-memories-https` |
| When | **Custom filter expression**, not **Wildcard pattern**: `(http.host eq "<custom-domain>" and not ssl)` |
| Then | Dynamic: `concat("https://", http.host, http.request.uri.path)`, status **301**, preserve query string |

Do **not** turn on *Always Use HTTPS*: it would change every site of the parent domain.

### Step 11 — Turn on the alerts and run a backup

1. Create the health ping task. `-NoBackupTask` also deletes the nightly backup task if an earlier run created it:

   ```powershell
   C:\FamilyMemories\install-tasks.ps1 -NoBackupTask
   ```

2. Plug in the backup drive, run the backup, and confirm that a new file appears in `<backup-folder>`. Do the same
   before each release and at least weekly:

   ```powershell
   C:\FamilyMemories\backup.ps1 -Destination '<backup-folder>'
   ```

   Until Step 14 is done, it ends with the warning that the copy to Google Drive is not set up. After Step 14, it ends
   with the copy: wait for `Copied to Google Drive`, which can take hours the first time.
3. Unplug the drive (Step 4).
4. At Healthchecks.io, `site` and `backup` must be green within 10 minutes.

### Step 12 — Prove it

1. On a phone with Wi-Fi **off**, open `https://<custom-domain>`.
2. Do the restore drill of Section 5.
3. Complete the checklist of Section 6.

### Step 13 — Create the Admin

Until then, nobody can enter. If `C:\FamilyMemories\set-admin.ps1` does not exist, repeat Step 3 first.

1. Run this. It asks for a username, then twice for a password of at least 12 characters, which stays hidden while you
   type or paste it. Let the password manager create the password:

   ```powershell
   C:\FamilyMemories\set-admin.ps1
   ```

   It must say `The Admin is saved.`
2. Sign in at `https://<custom-domain>/admin`, and add people on the page **Thành viên**.

### Step 14 — Copy the backup to Google Drive

About half an hour, once ([SPEC-006](../specs/006-google-drive-backup/spec.md)). Every backup and release then copies
the backup to one private folder in Google Drive. The server can use only the files that it created there: it cannot
see your other files or your email. Family Memories does not encrypt the copy.

**Only you sign in to Google.** Never post the client ID, the client secret, `rclone.conf`, the recovery codes, your
account address, or a screenshot that shows one.

1. **Protect the account.** At <https://myaccount.google.com/security>, turn on **2-Step Verification**. Create
   **backup codes** and keep them **outside the house**, for example with a relative: after a fire, you must be able to
   sign in without anything that was kept here. Confirm that nobody else can sign in to this account. Sharing its
   storage plan with the family is fine.
2. **Create the Google client.** Sign in to Google Cloud with the same account and open
   <https://console.cloud.google.com/auth/overview/personal>:
   1. When it asks for a project, choose **Create a new project**.
   2. Application type: **Desktop app**. Leave the box about an AI-powered agent empty. Accept the terms and click
      **Continue**.
   3. Save the **client ID** and **client secret** in the password manager **before closing the window**: the secret is
      shown only once.
   4. With the new project selected at the top, search for **Google Drive API** and click **Enable**.
   5. Open **Audience**: the user type must be **Personal** (C-22).
3. **Install rclone,** the program that makes the copy. This downloads version 1.76.1, compares its checksum and
   installs it in `C:\FamilyMemories\rclone`. It must print `rclone v1.76.1`:

   ```powershell
   & {
       $ErrorActionPreference = 'Stop'
       $name = 'rclone-v1.76.1-windows-amd64'
       $sha256 = 'DD427474E0CDB8BF1461C742340C893F153EC7BEDE92E5C1C80659248EC1DFA8'
       $zip = "$env:TEMP\$name.zip"
       [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
       Invoke-WebRequest "https://github.com/rclone/rclone/releases/download/v1.76.1/$name.zip" -OutFile $zip -UseBasicParsing
       if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $sha256) {
           Remove-Item -LiteralPath $zip
           throw 'The download does not have the expected checksum. Do not use it.'
       }
       Expand-Archive -LiteralPath $zip -DestinationPath "$env:TEMP\rclone" -Force
       New-Item -ItemType Directory C:\FamilyMemories\rclone -Force | Out-Null
       Copy-Item "$env:TEMP\rclone\$name\rclone.exe" C:\FamilyMemories\rclone -Force
       Remove-Item -LiteralPath $zip, "$env:TEMP\rclone" -Recurse
       & C:\FamilyMemories\rclone\rclone.exe version | Select-Object -First 1
   }
   ```

   **Replacing rclone** (SPEC-006 R-608): when a security update is needed, a pull request changes the version and the
   checksum in this item. Repeat Step 3 for that commit, then this item, while no copy is running.
4. **Set the upload limit.** The copy uses at most 1 MiB/s, so it leaves room for the family. Measure the upload speed of
   the home, for example at <https://www.speedtest.net> while nobody else uses the internet, and allow about half of it:
   divide the Mbit/s by 16. For 40 Mbit/s, add this line to `C:\FamilyMemories\.env`, without quotation marks:

   ```dotenv
   FM_CLOUD_UPLOAD_LIMIT=2.5M
   ```

   Without the line, the limit stays at `1M`.
5. **Sign in.** Run:

   ```powershell
   C:\FamilyMemories\cloud-backup.ps1 -Setup
   ```

   It asks for the client ID, the client secret and the ping address of `cloud` (Step 5); the last two stay hidden. Then
   Google's sign-in opens in the browser. Sign in with the account of item 1. Google must ask only for access to the
   files that you use with this app; if it asks for all of Google Drive, close the window. If no browser opens, open
   the link that it shows, `http://127.0.0.1:53682/auth?state=...`, in a browser on this computer. Nothing changes until
   it succeeds.

   The first time, it makes the folder `Family Memories backup <date> <time>` in **My Drive**, with an empty file
   `family-memories-backup` in it, and says `The copy to Google Drive is set up`. You may rename or move the folder,
   but never share it (C-19), and never delete that file: without it, the copy stops.

   Run it again whenever Google has ended the access (Section 4) or the client changes. Make a new client in the same
   project of item 2: a client of another project cannot see the folder, and the setup then stops at its marker. It
   keeps the same folder and says `The sign-in is renewed`; press **Enter** to keep a current answer.

   | If it says | Action |
   |---|---|
   | `...\secrets is missing` | Do Section 2 first |
   | `...\rclone\rclone.exe is missing` | Item 3 |
   | `The client ID must end with ...` or `The client secret is missing` | Copy both again from the password manager |
   | `The ping address of "cloud" must start with https://, ...` | Use the address of `cloud`, not of `backup` or `site` |
   | `The sign-in did not finish` or `... Google refused the sign-in` | Run it again. If it repeats, check item 2: the client ID and secret, the Google Drive API, and **Personal** |
   | `...\rclone.conf names no backup folder` | The file is damaged. Delete it and run this again: it makes a new folder |
   | `The marker family-memories-backup is not in the backup folder of Google Drive, so nothing was changed` | Restore the folder or that file from the **Trash** on the Google Drive website. If it is gone for good, delete `secrets\rclone.conf` and run this again |
   | `Google Drive has <number> folders named ...` | Run it again. Afterwards, delete the empty folders of that name on the website |
6. **The first copy.** Plug in the drive and run the backup of Step 11, item 2. Wait for `Copied to Google Drive`, then
   unplug the drive. At Healthchecks.io, `cloud` must be green. A copy that was stopped continues where it ended, with
   the drive plugged in:

   ```powershell
   C:\FamilyMemories\cloud-backup.ps1 -Source '<backup-folder>'
   ```

**What is copied:** the database backups and the original photos, as the backup wrote them, nothing else of the drive.
Google Drive keeps the newest 30 database backups, and each original as long as the drive keeps it. Removed files go to
Google Drive's trash, where Google deletes them after 30 days.

**Withdrawing the access,** for example if the server is stolen: at <https://myaccount.google.com/connections>, open the
app with the name of the project of item 2, and delete its connections. Then delete
`C:\FamilyMemories\secrets\rclone.conf`. The password does not change, and the files stay in Google Drive. Backups then
only warn that the copy is not set up, and `cloud` emails you after 8 days: pause it at Healthchecks.io if that is
intended. To give the access again, repeat item 5: without `rclone.conf`, it makes a **new** folder, and the next copy
uploads everything again. Delete the old folder only when that copy has succeeded.

## 3. After a power cut or a restart

1. Sign in to Windows.
2. Start **Docker Desktop**, and wait until it says that the engine is running.
3. Within a few minutes, the site works and Healthchecks.io turns green. Nothing else is needed.

If it does not, run these in order and read the last lines of the part that is not running:

```powershell
docker compose -f C:\FamilyMemories\compose.yml ps
docker compose -f C:\FamilyMemories\compose.yml logs --tail 50
```

## 4. Release and roll back

**Release:** choose a commit of `main` with green CI, plug in the backup drive, then:

```powershell
C:\FamilyMemories\release.ps1 <sha> -BackupDestination '<backup-folder>'
```

It backs up the database and original photos, applies any migration, starts the version and checks it. If a step fails, it says which one
and stops. The running version is at `https://<custom-domain>/version.json`.

After `Released`, or after the message of a failed step, it copies the backup to Google Drive. The site already runs the
new version and does not wait for the copy. Wait for `Copied to Google Drive`, then unplug the drive (Step 4). If you
cannot wait, press **Ctrl+C**, and later run the copy with the drive plugged in:
`C:\FamilyMemories\cloud-backup.ps1 -Source '<backup-folder>'`.

For the first release with photos, wait until Slice 4 (#102) has merged and its image is published. Repeat Step 3
to install the updated scripts and Compose file, then follow Step 8. After releasing, sign in from a phone, upload
a few invented photos, and open their WebPs. Run a backup and check that the originals are on the drive.
Delete the invented photos from the site and confirm they disappear.

| Problem | Action |
|---|---|
| The new version is broken | `release.ps1 <previous-sha> -BackupDestination '<backup-folder>'`. Do not touch the database: the previous version works with the new schema |
| A migration is wrong, data intact | Release a corrective migration |
| Data is lost or damaged | Section 5 |
| The backup says that photos need attention | See below. `release.ps1` also stops until this is solved |
| The Admin's username or password is forgotten | Step 13, item 1, with new ones. It signs the Admin out on every device |
| The copy to Google Drive failed | See below. The backup on the drive is still good, and the release is not undone |
| The server and the backup drive are both lost | Section 5, *From Google Drive* |
| The server is dead | Section 2 on another computer, then Section 5. In Step 4 the folder already exists: keep it, but do not use it yet. **Make the releases of Step 9 with a new, empty folder as `<backup-folder>`,** for example `E:\FirstRelease`: the new database is empty, and the real folder would stop the release. Use the real folder in Section 5 and from then on, then delete the other one |
| The backup says that the clock is wrong, that the database lists no photos, or that it would archive many originals | See below |
| The Admin page says that the disk is almost full, or the family says that photos are not accepted | See below |

### The backup says that photos need attention

The backup compares the originals on the server and on the drive with the database. If something is wrong, it names the
photos, sends the failure ping, and moves or erases nothing on the drive. The database is still backed up, and the older
backups stay until the problem is solved.

**Do not delete a photo on the site yet.** First check that `FM_PHOTO_FOLDER` in `C:\FamilyMemories\.env` is the right
folder and that its disk is connected, above all if the backup names many photos. Then, for each photo:

| Message | Action |
|---|---|
| `the original is missing on the server`, `... is damaged` or `... cannot be read` | Run the commands below. They compare the file on the server and every copy on the drive with the database |
| `its copy was corrupted on the way to the drive, twice` | The original is good. Run the backup again. If it happens again, check the cable and the drive |
| `its copy on the drive has the wrong size` | Move the named file out of the backup folder. The next backup copies the original again |
| `the original was not copied` | Run the backup again |
| `its copy on the drive is damaged, and no good copy is left` or `its copy on the drive cannot be read` | Nothing was erased. If the message says that the original on the server is good, move the named copy in `photos\originals` out of the backup folder: the next backup copies the original again. Otherwise compare the copy in Google Drive (*The copy to Google Drive failed*, below) before anything else |

A warning that a copy `did not match the database, and was replaced by the good copy` needs no action: the backup put a
good copy in `photos\originals` before the old one in `photos\deleted` expired.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $id = [guid](Read-Host 'ID of the photo')
    $backup = Join-Path '<backup-folder>' 'photos'
    $photoFolder = Read-Host 'Full path of the photo folder of the server'
    $query = @"
SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY/MM') || '/' || id || '.' ||
       CASE original_format WHEN 'jpeg' THEN 'jpg' ELSE original_format END || ' ' || encode(original_sha256, 'hex')
FROM photos WHERE id = '$id';
"@
    $row = docker compose -f C:\FamilyMemories\compose.yml exec -T db psql -v ON_ERROR_STOP=1 -U family_memories_admin -At -c $query family_memories
    if ($LASTEXITCODE -ne 0) { throw 'Could not read the database.' }
    if (-not $row) { throw 'The database does not list this photo.' }
    $path, $sha256 = $row -split ' '
    # Computed directly: Get-FileHash is missing in a Windows PowerShell started from PowerShell 7
    function Test-Original($file) {
        if (-not [IO.File]::Exists($file)) { return $false }
        try { $stream = [IO.File]::OpenRead($file) } catch { throw "Cannot read $file. $($_.Exception.Message)" }
        try { $hash = [Security.Cryptography.SHA256]::Create().ComputeHash($stream) } finally { $stream.Dispose() }
        [BitConverter]::ToString($hash).Replace('-', '') -eq $sha256
    }

    $original = Join-Path $photoFolder "originals\$path"
    if (Test-Original $original) { return 'The original on the server is good. Run the backup again.' }
    $folders = @(Join-Path $backup 'originals')
    $folders += Get-ChildItem -LiteralPath (Join-Path $backup 'deleted') -Directory -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -match '^\d{8}$' } | ForEach-Object FullName
    $copy = $folders | ForEach-Object { Join-Path $_ $path } | Where-Object { Test-Original $_ } | Select-Object -First 1
    if ($null -eq $copy) { throw 'No copy on the drive matches the database.' }

    New-Item -ItemType Directory (Split-Path -Parent $original) -Force | Out-Null
    if (Test-Path -LiteralPath $original) {
        Rename-Item -LiteralPath $original "$(Split-Path -Leaf $original).damaged-$(Get-Date -Format yyyyMMddHHmmss)"
    }
    Copy-Item -LiteralPath $copy -Destination $original
    if (-not (Test-Original $original)) { throw 'The file on the server is still wrong. Run this again.' }
    "Copied back from $copy"
}
```

- **It says `Copied back` or that the original is good:** run the backup again. It must succeed. A damaged file stays
  beside the original with `.damaged` in its name; delete it after that backup.
- **It says `Cannot read` and names a file:** close the program that uses it, such as a photo viewer or a running
  backup, and run the commands again. Never treat this as a lost photo.
- **It says `No copy on the drive matches the database`:** the original is lost. Only now ask the person who uploaded it
  whether they still have the photo, and to delete it on the site and upload it again. Deleting it also removes the
  version that the site still shows. If they no longer have the photo, save that version first.

A warning that a photo `was deleted during the backup, before it was ever copied` needs no action.

### The backup stops before it has made a backup

| Message | Action |
|---|---|
| `The clock of this computer is wrong, or was wrong before` | Correct the clock of Windows. If the clock is right, the named file has a wrong date: move it out of the backup folder. If it is also in Google Drive, move it to the trash there (*The copy to Google Drive failed*, below). Then run the backup again |
| `The database lists no photos, but the drive has originals` | **Every photo really was deleted on the site,** for example the invented ones after a test: run the command below once. **Anything else,** such as a new or repaired server: do not run it. Restore first (Section 5) |
| `This backup would archive <number> of <number> originals on the drive` | More than half of the photos, and more than 20, would count as deleted. **They really were deleted on the site:** run the command below once. **Otherwise** the database is probably wrong, for example restored from the wrong dump or a new server with a few test photos: do not run it. Check the database, and restore if needed (Section 5) |

```powershell
C:\FamilyMemories\backup.ps1 -Destination '<backup-folder>' -AllPhotosDeleted
```

It moves the originals on the drive to `photos\deleted`, where they are kept as in Step 4. Then repeat the release, if
one had stopped.

### The copy to Google Drive failed

The backup and the release then end with `The backup on the external drive is good, but the copy to Google Drive
failed:` and the reason, and `cloud` emails you. The copy never changes the external drive, and never replaces a file
that is already in Google Drive. After you have corrected the cause, plug in the drive and run the copy again. It
continues with what is missing:

```powershell
C:\FamilyMemories\cloud-backup.ps1 -Source '<backup-folder>'
```

| Message | Action |
|---|---|
| `The copy to Google Drive is not set up` | Normal until Step 14. After it: `secrets\rclone.conf` was deleted. Do Step 14, item 5 |
| `...\rclone\rclone.exe is missing` | Step 14, item 3 |
| `FM_CLOUD_UPLOAD_LIMIT in .env must be a number of MiB/s` | Correct the line in `C:\FamilyMemories\.env` (Step 14, item 4) |
| `The backup folder ... is missing. Is the external drive connected?` | Plug in the drive. If Windows gave it another letter, use the new path |
| `Could not lock ...` | Another copy is still running, perhaps in another PowerShell window. Wait for it, or close that window |
| `There is no last-backup.json in ...` | The path is not the backup folder, or no backup has fully succeeded since the scripts were updated: run `backup.ps1` |
| `last-backup.json in ... cannot be read`, `The last backup, ..., is damaged` or `... is not on the external drive` | Run `backup.ps1` again |
| `The newest backup, ..., did not fully succeed` | Correct what the backup reported (above), and run it again |
| `The folder ...\photos\originals is missing` | The path is not the backup folder |
| `The marker family-memories-backup is not in the backup folder of Google Drive` | On the Google Drive website, look in the **Trash** for the folder or that file, and restore it. If it is gone for good, delete `secrets\rclone.conf` and do Step 14, item 5: this makes a new folder |
| `... no connection to Google` | Run the copy again when the internet works. It continues |
| `... Google refused the sign-in` | Step 14, item 5. If it is refused again, check that the client of Step 14, item 2 still exists and is **Personal** |
| `... Google Drive is full` or `... has less than 100 GB free` | Make space in Google Drive, or buy more. The copy is kept, but no new one is complete until there is space |
| `Google did not say how much space is free` | Run the copy again. If it happens every time, ask in an issue, without the account |
| `The answer of rclone could not be read` | Run the copy again. If it happens every time, ask in an issue, without the account |
| `rclone failed (exit <number>). See the runbook.` and no other reason | Run the copy again. If it fails again, run the command below for rclone's own message |

```powershell
C:\FamilyMemories\rclone\rclone.exe about google: --config C:\FamilyMemories\secrets\rclone.conf
```

Its messages can show the account or the folder: read them, but never post them.

**Messages about one file** name the photo by its ID, or the database backup by its name:

| Message | Action |
|---|---|
| `it could not be copied` or `it is not in Google Drive` | Run the copy again |
| `it is no longer on the external drive` | A file left the drive after the backup. Run `backup.ps1` again |
| `the file on the external drive differs from the one in Google Drive, which was kept` | An original or a database backup never changes, so the file on the drive was altered. **Do not delete the one in Google Drive:** it may be the only good copy. Run the command below with the ID or the name from the message. It sets the drive's file aside with `.damaged` in its name and puts back the copy from Google Drive; for a photo that the site still has, the next backup copies it again from the server instead. Then run `backup.ps1`, and delete the `.damaged` files once its copy has succeeded |
| `the file in Google Drive differs from the one on the external drive, and both are kept` | One of them was damaged after an earlier copy, and the copy cannot tell which. For a photo, download the one in Google Drive from the website (as below, but choose **Download**) and open both. If the drive's is wrong, run the command below. If the one in Google Drive is wrong, delete it as below and run the copy again. For a database backup, or if you cannot tell, delete neither and ask in an issue, without the account |
| `the file in Google Drive is not the one that was backed up` or `the file in Google Drive differs from the external drive` | The file in Google Drive was damaged. Delete it as below, then run the copy again: it uploads the good copy from the drive |

The command compares each copy on the drive with the one in Google Drive, and changes only those that differ. rclone's
messages can show the account: read them, but never post them.

```powershell
& {
    $ErrorActionPreference = 'Stop'
    $name = (Read-Host 'ID of the photo, or name of the database backup').Trim()
    $folder = '<backup-folder>'
    $rclone = 'C:\FamilyMemories\rclone\rclone.exe'
    $conf = 'C:\FamilyMemories\secrets\rclone.conf'
    $originals = Join-Path $folder 'photos\originals'
    if ($name -match '^family-memories-\d{8}-\d{6}\.dump$') {
        $files = @(Get-Item -LiteralPath (Join-Path $folder $name))
    }
    else {
        $id = [guid]$name
        $folders = @($originals)
        $folders += Get-ChildItem -LiteralPath (Join-Path $folder 'photos\deleted') -Directory -ErrorAction SilentlyContinue |
            Where-Object { $_.Name -match '^\d{8}$' } | ForEach-Object FullName
        $files = @($folders | ForEach-Object { Get-ChildItem -LiteralPath $_ -Recurse -File -Filter "$id.*" } |
            Where-Object { $_.Name -match '^[0-9a-f-]{36}\.(jpg|png|heic)$' })
    }
    if ($files.Count -eq 0) { throw 'The drive has no such file.' }
    foreach ($file in $files) {
        $path = $file.Name
        if ($file.Extension -ne '.dump') { $path = "photos/$($file.Directory.Parent.Name)/$($file.Directory.Name)/$path" }
        $sha256 = @(& $rclone hashsum sha256 --download "google:$path" --config $conf)
        if ($LASTEXITCODE -ne 0 -or $sha256.Count -ne 1) { throw "Could not read $path in Google Drive. Run this again." }
        if ((Get-FileHash -LiteralPath $file.FullName).Hash -eq $sha256[0].Split(' ')[0]) {
            "$($file.FullName) matches Google Drive."
            continue
        }
        $aside = "$($file.FullName).damaged-$(Get-Date -Format yyyyMMddHHmmss)"
        if ($file.FullName.StartsWith("$originals\", 'OrdinalIgnoreCase')) {
            Move-Item -LiteralPath $file.FullName $aside
            "Set aside $($file.FullName). Run backup.ps1: it copies the photo again from the server."
            continue
        }
        & $rclone copyto "google:$path" "$($file.FullName).from-google" --config $conf
        if ($LASTEXITCODE -ne 0) { throw 'The download failed. Run this again.' }
        Move-Item -LiteralPath $file.FullName $aside
        Move-Item -LiteralPath "$($file.FullName).from-google" $file.FullName
        "Replaced $($file.FullName) with the copy from Google Drive."
    }
}
```

**Deleting one file in Google Drive by hand:** on <https://drive.google.com>, open the backup folder of Step 14, then
`photos`, the year and the month of the photo, or the folder itself for a database backup. Right-click the file whose
name starts with the ID, or has the name, from the message, and choose **Move to trash**. Never delete anything else
there: the copy decides itself what has expired.

These messages need no action: `Nothing was removed from Google Drive, because a backup ran during the copy` and
`... because the external drive does not have <backup>, one of the newest 30 backups there. This is normal after a new
drive.` Removal starts again by itself when the drive has 30 backups that are also in Google Drive. **But if the date in
the name of `<backup>` is later than today,** the clock was wrong when it was made, and removal would never start again:
move that file to the trash in Google Drive as above, and out of the backup folder on the drive if it is there.

### The Admin page says that the disk is almost full

The Admin page shows the free space of the disk that holds the photos: the disk of `FM_PHOTO_FOLDER` (Step 8), or `C:`
by default. While that disk has less than 10 GiB free, the site refuses new photos by itself. Viewing, deleting and
retrying photos keep working, and uploads start again by themselves, without a release or a restart, once there is
enough space. A photo that was already on its way is still stored, so the free space can end slightly below 10 GiB.

| Message above the space on the Admin page | Meaning | Action |
|---|---|---|
| None | 50 GiB or more free | Nothing |
| "Ổ đĩa sắp đầy. Khi còn dưới 10 GiB, trang web sẽ ngừng nhận ảnh." | Less than 50 GiB free, about one year of photos | Within the next weeks, make room or move the photos to a larger disk, as below. Check the backup drive too (C-18) |
| "Trang web đang tạm ngừng nhận ảnh vì ổ đĩa còn dưới 10 GiB. Hãy giải phóng chỗ trống trên ổ đĩa." | Less than 10 GiB free: uploads have stopped. For each photo they send, the family sees "Trang web đang tạm ngừng nhận ảnh vì ổ đĩa sắp đầy. Bạn hãy báo cho người quản trị." | Make room now, as below. Then reload the Admin page. Once the message is gone or is the first one, tell the family to tap **Thử lại** on each photo |

To make room:

1. **Never delete anything** in `C:\FamilyMemories`, in the photo folder or on the backup drive to make room: they hold
   the database, the originals and the backups. Do not delete photos on the site for room either, unless the family
   agrees.
2. If the photos are on `C:`, open Windows **Settings > System > Storage > Temporary files** and remove them, then
   empty the Recycle Bin.
3. If that is not enough, or the photos have a disk of their own, move them to a larger disk as Step 8 describes: stop
   the app, copy the whole folder, change `FM_PHOTO_FOLDER`, then release again.

The Admin page shows only the photo disk. When the photos have a disk of their own, also check that `C:` keeps free
space: the database and Docker are there.

## 5. Restore the database and photos

A backup is restored into a **new** database beside the current one, so a mistake destroys nothing. If the backup drive
is lost too, start with *From Google Drive* at the end of this section.

1. Choose the backup file on the drive. **After a failure, choose one from before it:** the newest can be of a database
   that was already empty or damaged. Copy it into the database container:

   ```powershell
   cd C:\FamilyMemories
   $file = Read-Host 'Full path of the backup file'
   docker compose cp $file db:/tmp/restore.dump
   docker compose exec db createdb -U family_memories_admin family_memories_restored
   docker compose exec db pg_restore -U family_memories_admin --exit-on-error -d family_memories_restored /tmp/restore.dump
   ```

2. Open the restored database, and check that it lists the migrations and holds the data you expect:

   ```powershell
   docker compose exec db psql -U family_memories_admin family_memories_restored
   ```

   ```sql
   SELECT * FROM "__EFMigrationsHistory";
   SELECT (SELECT count(*) FROM posts) AS posts, (SELECT count(*) FROM photos) AS photos,
          (SELECT count(*) FROM comments) AS comments, (SELECT count(*) FROM reactions) AS reactions;
   \dt
   \q
   ```

   Compare the counts with what the site showed when the backup was made. Item 3 checks the photos only: it also
   succeeds when the posts are missing. If something is missing, delete the restored database as in item 4, and start
   again with another backup. In a backup from before the posts, the second command fails, because those tables do not
   exist yet.

3. Restore the original photos. For a drill, use a new temporary photo folder. For real recovery, stop the app with
   `docker compose stop app` before copying into the folder from Step 8. Use the photo backups beside the chosen
   dump. Copy current originals first, then each dated archive, newest first. These commands keep originals
   already present and stop if a copy fails:

   ```powershell
   $photoFolder = Read-Host 'Full path of the target photo folder'
   $source = Join-Path (Split-Path -Parent $file) 'photos'
   $target = Join-Path $photoFolder 'originals'
   $copies = @(Join-Path $source 'originals')
   $deleted = Join-Path $source 'deleted'
   if (Test-Path -LiteralPath $deleted -PathType Container) {
       $copies += Get-ChildItem -LiteralPath $deleted -Directory |
           Where-Object { $_.Name -match '^\d{8}$' } | Sort-Object Name -Descending |
           ForEach-Object FullName
   }
   foreach ($copy in $copies) {
       if (Test-Path -LiteralPath $copy -PathType Container) {
           robocopy $copy $target /E /XC /XN /XO /XJ /R:2 /W:1
           if ($LASTEXITCODE -ge 8) { throw 'Photo restore failed. Check the Robocopy errors before starting the app.' }
       }
   }
   ```

   For a dump that contains the `photos` table, compare every original with the checksum in the restored database. If one
   is missing or wrong, this looks for a good copy in the other folders of the drive. It can take a while:

   ```powershell
   & {
       $query = @'
   SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY/MM') || '/' || id || '.' ||
          CASE original_format WHEN 'jpeg' THEN 'jpg' ELSE original_format END || ' ' || encode(original_sha256, 'hex')
   FROM photos;
   '@
       $rows = @(docker compose exec -T db psql -v ON_ERROR_STOP=1 -U family_memories_admin -At -c $query family_memories_restored)
       if ($LASTEXITCODE -ne 0) { throw 'Could not list the photos in the restored database.' }
       if ($rows.Count -eq 0 -and (Get-ChildItem -LiteralPath $copies[0] -Recurse -File -ErrorAction SilentlyContinue)) {
           throw 'This backup lists no photos, but the drive has originals. Choose an earlier backup.'
       }
       # Computed directly: Get-FileHash is missing in a Windows PowerShell started from PowerShell 7
       function Test-Original($file, $sha256) {
           if (-not [IO.File]::Exists($file)) { return $false }
           try { $stream = [IO.File]::OpenRead($file) } catch { throw "Cannot read $file. $($_.Exception.Message)" }
           try { $hash = [Security.Cryptography.SHA256]::Create().ComputeHash($stream) } finally { $stream.Dispose() }
           [BitConverter]::ToString($hash).Replace('-', '') -eq $sha256
       }
       $lost = @()
       foreach ($row in $rows) {
           $path, $sha256 = $row -split ' '
           $original = Join-Path $target $path
           if (Test-Original $original $sha256) { continue }
           $good = $copies | ForEach-Object { Join-Path $_ $path } | Where-Object { Test-Original $_ $sha256 } | Select-Object -First 1
           # Also without a good copy, so that the next backup reports the photo as missing
           if (Test-Path -LiteralPath $original) {
               Rename-Item -LiteralPath $original "$(Split-Path -Leaf $original).damaged-$(Get-Date -Format yyyyMMddHHmmss)"
           }
           if ($null -ne $good) {
               Copy-Item -LiteralPath $good -Destination $original
           }
           if (-not (Test-Original $original $sha256)) { $lost += $path }
       }
       if ($lost.Count -gt 0) { throw "No good original for $($lost.Count) of $($rows.Count) photos: $($lost -join ', ')" }
       "All $($rows.Count) originals match the restored database."
   }
   ```

   If it says that the backup lists no photos, delete the restored database as in item 4, and start again with an earlier
   backup. If it names photos, try an older copy of the drive, or Google Drive, if you have one. Their damaged files stay
   beside them with `.damaged` in the name, and every backup reports these photos as missing until they are copied back
   or deleted on the site. Continue without them only if you accept that they are lost. If it says `Cannot read`, close
   the program that uses the file and run it again.

   There can be more originals on disk than photos in the restored database: those of later dumps, and those of photos
   deleted on the site, which the backups keep until they are older than the oldest dump. The restored site only shows
   photos in its database. On startup the worker rebuilds missing WebPs. Those photos show as **Đang xử lý** until they
   are ready.

4. **If this is a drill,** record the count and clean up the temporary photo folder when you are done. Delete the
   restored database and stop here:

   ```powershell
   docker compose exec db dropdb -U family_memories_admin family_memories_restored
   docker compose exec -u root db rm /tmp/restore.dump
   ```

5. **If this is a real recovery,** open the restored database while the app is stopped:

   ```powershell
   docker compose exec db psql -U family_memories_admin family_memories_restored
   ```

   > **Warning: do not skip this.** The backup also brings back old access: people revoked, links replaced and an Admin
   > password changed after it was made. The site does not show which links are old. So this closes **all** access, and
   > item 8 gives it again.

   ```sql
   BEGIN;
   DELETE FROM sessions;
   UPDATE members SET password_hash = NULL, access_changed_at = now() WHERE role = 'Admin';
   UPDATE members SET link_hash = NULL, access_changed_at = now(), revoked_at = now()
       WHERE role = 'Member' AND revoked_at IS NULL RETURNING name;
   COMMIT;
   ```

   It lists the people who had access when the backup was made, and must end with `COMMIT`. If it ends with anything
   else, nothing was closed: stop here. Otherwise, type `\q`.

6. Swap the databases. The damaged one is kept:

   ```powershell
   docker compose exec db psql -U family_memories_admin postgres
   ```

   ```sql
   ALTER DATABASE family_memories RENAME TO family_memories_damaged;
   ALTER DATABASE family_memories_restored RENAME TO family_memories;
   REVOKE CONNECT ON DATABASE family_memories FROM PUBLIC;
   GRANT CONNECT ON DATABASE family_memories TO family_memories_app;
   \q
   ```

   ```powershell
   docker compose exec -u root db rm /tmp/restore.dump
   docker compose up --detach --wait app
   ```

7. Confirm that `https://<custom-domain>/api/health/ready` answers.
8. Give access again:

   1. Run `C:\FamilyMemories\set-admin.ps1` and choose a **new** password.
   2. Sign in at `https://<custom-domain>/admin`. On the page **Thành viên**, everyone is **Đã thu hồi**.
   3. For each person who should have access today, choose **Cho vào lại** and send them the new link. Leave out anyone
      you had revoked, and add again anyone added after the backup.

9. Look at the site. Delete `family_memories_damaged` only when you are certain.

### From Google Drive

When the server **and** the backup drive are lost, for example after a fire or a theft, the backup comes from Google
Drive ([SPEC-006](../specs/006-google-drive-backup/spec.md) FR-610). Nothing from the old server is needed:

| You need | From where |
|---|---|
| A Windows computer | Section 1 |
| The scripts and the image of the site | GitHub, both public (Step 3, Step 9) |
| The Google account | Its password and backup codes, kept outside the house (Step 14, item 1) |
| Cloudflare, Healthchecks.io and the email account | Their passwords, from the password manager |
| A backup drive | A new one, for the backups from now on |
| The database passwords | None: `init-secrets.ps1` makes new ones |

1. Set up the new server by Section 2 up to Step 9, with a new, empty backup folder for the releases, as for a dead
   server (Section 4). **Do not do Step 14 yet,** so that the empty database is not copied. Install rclone as in Step
   14, item 3.
2. Make a **second, read-only** access, which does not depend on the server's. In Google Cloud, open the project of Step
   14, item 2, then **Clients > Create client**, application type **Desktop app**, name `restore` **[verify]**. Then
   sign in with it into a temporary settings file. Google must ask to **see and download** all of Google Drive, not to
   change it:

   ```powershell
   & {
       $ErrorActionPreference = 'Stop'
       $id = (Read-Host 'Client ID of the restore client').Trim()
       $secret = (New-Object Net.NetworkCredential('', (Read-Host 'Its client secret' -AsSecureString))).Password.Trim()
       C:\FamilyMemories\rclone\rclone.exe config create restore drive client_id $id client_secret $secret `
           scope drive.readonly --config "$env:TEMP\fm-restore.conf" | Out-Null
       if ($LASTEXITCODE -ne 0) { throw 'The sign-in did not finish. Run this again.' }
       'Signed in.'
   }
   ```

   This access can read your whole Google Drive, so item 6 removes it.
3. Find the backup folder and its database backups. The first command lists the folders of **My Drive**; the backup
   folder is named `Family Memories backup <date> <time>`, unless you renamed it. When it asks for the name, copy it
   from that list, without the `/` at the end:

   ```powershell
   $rclone = 'C:\FamilyMemories\rclone\rclone.exe'
   $conf = "$env:TEMP\fm-restore.conf"
   & $rclone lsf restore: --dirs-only --config $conf
   $cloud = 'restore:' + (Read-Host 'Name of the backup folder, from the list above, without the /')
   & $rclone lsf $cloud --include 'family-memories-*.dump' --config $conf
   ```

4. Download one database backup and the photos into a new, empty folder on the new backup drive. **Choose a backup
   from before the failure,** as in item 1 above. This gives the folder the layout of the backup drive, and rclone
   compares each file with Google's checksum on the way. With many photos it takes hours; if it stops, run these
   commands again in the same window, with the same two answers, and it continues. It must end with
   `The download is complete.`:

   ```powershell
   & {
       $folder = Read-Host 'Full path of a new, empty folder for the download'
       $dump = Read-Host 'Name of the database backup'
       & $rclone copy "$cloud/$dump" $folder --config $conf
       if ($LASTEXITCODE -ne 0) { throw 'The download of the database backup failed. Run it again.' }
       & $rclone copy "$cloud/photos" (Join-Path $folder 'photos\originals') --config $conf
       if ($LASTEXITCODE -ne 0) { throw 'The download of the photos failed. Run it again: it continues.' }
       'The download is complete.'
   }
   ```

5. Continue with items 1 to 9 above, in the same PowerShell window: for **Full path of the backup file**, give
   the folder of item 4, then `\` and the name of the database backup. They restore the database, compare every original
   with the checksum in the restored database, close all old access and start the site (FR-611).
6. Remove the read-only access: delete its settings file, then in Google Cloud delete the client `restore`
   **[verify]**:

   ```powershell
   Remove-Item "$env:TEMP\fm-restore.conf"
   ```

7. From now on, the download folder is `<backup-folder>`; delete the empty folder of the first releases. Do Step 14
   from item 4. Since the new server has no `rclone.conf`, it makes a **new** folder in Google Drive, and the first copy
   uploads everything again. Keep the old folder in Google Drive at least until that copy has succeeded: it also holds
   the older database backups.

Without rclone, the same files can be downloaded from the Google Drive website. Keep the layout: the database backup at
the top of the folder, and each photo in `photos\originals\<year>\<month>`.

## 6. Settings checklist

Run it after the setup, and whenever something looks wrong. Any "no" is drift: fix the server, or change the plan first
and then this file.

| ID | Where | Expected |
|---|---|---|
| C-01 | `docker compose ps` | Exactly `app`, `db` and `cloudflared`, all running |
| C-02 | The same, column **Ports** | No entry with `->`: no port is published |
| C-03 | `docker inspect` of each container | Restart policy `always` |
| C-04 | `docker compose exec app id` | Not `uid=0` |
| C-05 | `C:\FamilyMemories` and its folder `secrets` > Properties > Security | Only your account, Administrators and SYSTEM |
| C-06 | Home router | No port is forwarded to the server |
| C-07 | Docker Desktop > Settings > General | *Expose daemon on tcp://localhost:2375* is off |
| C-08 | Windows power settings | Never sleeps |
| C-09 | Cloudflare tunnel | One route only: `<custom-domain>` to `http://app:8080` |
| C-10 | Cloudflare Redirect Rules | `family-memories-https` is on, for `<custom-domain>` only |
| C-11 | Healthchecks.io | `site`, `backup` and `cloud` green, email on |
| C-12 | Task Scheduler | Health ping every 5 minutes, last result `0x0`; no task `Family Memories - Backup`. Another result means the site was not healthy or the ping did not reach Healthchecks.io |
| C-13 | `<backup-folder>` | The newest backup file is less than 8 days old; at most 30 backup files |
| C-14 | `/version.json` | The commit you released |
| C-15 | Database role `family_memories_app` | Cannot create a table |
| C-16 | Photo uploads | Use invented photos until the backup in Google Drive has been restored once as a test (SPEC-005 NFR-506, SPEC-006 AT-608) |
| C-17 | Photo folder > Properties > Security | Same protection as C-05. Docker can write to the mounted folder |
| C-18 | Photo disk and backup drive | Both have space for at least one more year of original photos (about 40–60 GB); the Admin page shows no message about the disk |
| C-19 | Google Drive website, the backup folder of Step 14 > **Share** | Only you have access, and **General access** is **Restricted** |
| C-20 | <https://myaccount.google.com/security> | 2-Step Verification is on; the backup codes are kept outside the house, and you know where |
| C-21 | Windows Explorer | The backup drive is not connected, unless a backup, a release or its copy is running |
| C-22 | Google Cloud, the project of Step 14 > **Audience**; and `Select-String '^scope' C:\FamilyMemories\secrets\rclone.conf` | User type **Personal**; the command prints only `scope = drive.file`. Run it yourself, and never post the file |

## 7. Remove everything

> **Warning: this permanently deletes the database.** Keep the backup drive until you are certain.

1. In Cloudflare, delete the route, the tunnel, the DNS record of `<custom-domain>` and the redirect rule.
2. Run `C:\FamilyMemories\install-tasks.ps1 -Remove`, and delete the three Healthchecks.io checks. Withdraw the
   access to Google Drive (Step 14). Keep the backup folder in Google Drive until you are certain, as the drive.
3. Run `docker compose -f C:\FamilyMemories\compose.yml down --volumes`.
4. Delete `C:\FamilyMemories`.

## 8. Sources

Read 2026-12-10:
[create a tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) ·
[redirect rules](https://developers.cloudflare.com/rules/url-forwarding/) ·
[Docker Desktop settings](https://docs.docker.com/desktop/settings-and-maintenance/settings/) ·
[Healthchecks.io checks](https://healthchecks.io/docs/configuring_checks/) ·
[PostgreSQL image](https://hub.docker.com/_/postgres)

Read 2026-12-17 for Step 14 and the restore from Google Drive:
[rclone with Google Drive](https://rclone.org/drive/) ·
[rclone 1.76.1](https://github.com/rclone/rclone/releases/tag/v1.76.1) ·
[Personal mode](https://support.google.com/cloud/answer/15549945) ·
[Google Drive permissions](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) ·
[trash, 30 days](https://developers.google.com/workspace/drive/api/guides/delete)

## 9. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-10 | 0.1.0 | First draft (issue #60). |
| 2026-12-10 | 1.0.0 | **Approved** by the project maintainer. Corrected when the steps are first run in Gate D. |
| 2026-12-10 | 1.0.1 | Matched to the scripts (T3-205, issue #65): `-SkipPublicCheck` for the first release, and the whole folder is protected. |
| 2026-12-11 | 1.1.0 | The Admin account (Step 12), and closing old access after a restore (Section 5). SPEC-004 T4-401, issue #77. **Approved** by the project maintainer. |
| 2026-12-13 | 1.2.0 | From the first run on the server (issue #66): an existing `cloudflared` (Step 6), the route fields (Step 8), the redirect filter (Step 9), and the backup deviation (Step 4). The DNS record of Step 8 is confirmed. **Approved** by the project maintainer. |
| 2026-12-13 | 1.2.1 | A real recovery also deletes the copy of the backup from the database container (Section 5 item 5), as the drill already did. From the SPEC-004 security review, finding I1 (issue #78). |
| 2026-12-13 | 1.3.0 | No encryption of the backup drive in Milestone 2 (plan v1.1.0, OQ-307): Step 4 renames the drive to `FM-BACKUP` instead of erasing and encrypting it, and C-13 no longer asks for BitLocker. The deviation of Step 4 is removed: once the drive is renamed, the nightly backup task of Step 10 works (issue #66). |
| 2026-12-13 | 1.4.0 | Manual backup (SPEC-003 v1.1.0, plan v1.2.0 OQ-307, issue #66): Step 4 creates a folder instead of renaming the drive; every backup and release passes `<backup-folder>`; Step 10 uses `install-tasks.ps1 -NoBackupTask` and runs the backup by hand; the `backup` check expects a ping every 7 days (Step 5); C-12, C-13, Section 4 and Section 7 match. T3-304: the labels of Steps 1, 6 and 9 are confirmed on the server, so no **[verify]** mark is left. |
| 2026-12-14 | 1.4.1 | C-12: a result other than `0x0` also means the ping did not reach Healthchecks.io, because `ping.ps1` now fails when it cannot send it (issue #67). The status records the approval of v1.4.0 by pull request #91. |
| 2026-12-14 | 1.4.2 | Step 4: the drive stays unencrypted when photos arrive, by the approval of SPEC-005 (issue #94). |
| 2026-12-15 | 1.5.0 | Add the photo folder, original-photo backup and restore, and checks C-16 through C-18 (SPEC-005 #102). **Approved** by the project maintainer in session. |
| 2026-12-16 | 1.6.0 | What to do when the backup says that photos need attention, and how to copy an original back (Section 4); which originals move to `deleted` (Step 4); when a release creates the photo folder (Step 8); no PowerShell ISE. SPEC-005 plan v1.3.0, issue #103. **Approved** by the project maintainer in session. |
| 2026-12-17 | 1.7.0 | Section 4: compare the server file and all copies with the database before deleting a photo, copy back only a copy with the right checksum, a wrong clock, and `-AllPhotosDeleted`. Section 5: choose a backup from before the failure, and compare the checksums of restored originals. A replaced server makes its first release with an empty backup folder. Step 3 is never repeated for an older version. SPEC-005 plan v1.3.1, issue #103. |
| 2026-12-17 | 1.7.1 | Step 4 and C-16: real photos wait for the backup in Google Drive, which is not encrypted by Family Memories, by the approval of SPEC-006. No step changes. |
| 2026-12-19 | 1.8.0 | The copy to Google Drive (SPEC-006 plan §6, §7, T6-301, issue #123): Step 14 with the Google client, rclone and its replacement, the upload limit, the setup and withdrawing access; the `cloud` check (Step 5); the drive is unplugged between backups (Step 4, Step 11, Section 4); the messages of the copy and deleting a wrong file in Google Drive (Section 4); the restore from Google Drive (Section 5); C-11 and C-19 … C-22; Section 7. **Approved** by the project maintainer in session, 2026-12-19. |
| 2026-12-19 | 1.8.1 | From the independent review T6-302 (issue #123), Section 4: a file on the drive that differs from Google Drive is repaired from the good copy by a new command, and the one in Google Drive is never deleted for it; what to do when the copy cannot tell which of two copies is right; a backup with a wrong date is also removed from Google Drive; the message `The answer of rclone could not be read`. Step 14: the sign-in link is shown, and a new client must be in the same project. **Approved** by the project maintainer in session, 2026-12-19. |
| 2026-12-19 | 1.9.0 | What to do for each message of the Admin page about the photo disk, and how to make room without deleting the database, originals or backups (Section 4); C-18 expects no such message. SPEC-005 plan v1.4.0 DEC-512, R-511, T5-602, issue #116. **Approved** by the project maintainer in session, 2026-12-19. |
| 2026-12-19 | 1.10.0 | From the independent review of issue #118 (SPEC-005 plan v1.5.0, T5-702, issue #138), Section 4: copying back computes each checksum directly and stops with `Cannot read` instead of calling a photo lost; the backup's new messages about a damaged copy that is still needed and a large deletion, which also needs `-AllPhotosDeleted`. Section 5: the restore sets aside a damaged original without a good copy, so that every backup reports it. **Approved** by the project maintainer in session, 2026-12-19. |
| 2027-01-01 | 1.10.1 | From the restore test T6-402 (SPEC-006, issue #124), Section 5: a command counts the restored posts, photos, comments and reactions, because the comparison of the photos also succeeds without posts; why there can be more originals than photos in the database. *From Google Drive*: the prompt says where the name of the backup folder comes from, and a failed download stops the commands after it. |
