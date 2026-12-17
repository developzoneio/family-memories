# Home Server Runbook

> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-10 (stated in session, issue #60); v1.0.1 matches the scripts (issue #65); **v1.1.0 approved 2026-12-11** (issue #77); **v1.2.0 approved 2026-12-13** (issue #66); v1.2.1 approved by merging the pull request of issue #78; v1.3.0 approved by merging pull request #90 (no encryption); v1.4.0 approved by merging pull request #91 (manual backup); v1.4.1 is approved by merging its pull request (issue #67); v1.4.2 approved with SPEC-005, 2026-12-14; v1.5.0 approved 2026-12-15 (issue #102); v1.6.0 approved 2026-12-16 (issue #103); v1.7.0 approved 2026-12-17 (issue #103); v1.7.1 approved with SPEC-006, 2026-12-17  
> **Implements:** [SPEC-003](../specs/003-home-server-deployment/spec.md) FR-301, FR-302, FR-304, FR-305, FR-315 and its
> [plan](../specs/003-home-server-deployment/plan.md); [SPEC-004](../specs/004-family-access/spec.md) FR-401, NFR-410  
> **Last updated:** 2026-12-17

Sets up the Family Memories server, releases a version, and restores the database and photo originals. Its scripts are in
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

Repeat item 2 whenever a **newer** version changes `infra/home-server/`. It does not touch the secrets. Never repeat it
for an older version, also not when you roll back: it would bring back an older `backup.ps1`.

### Step 4 — Prepare the backup drive

The drive is **not encrypted** in Milestone 2 (plan OQ-307, decided 2026-12-13): anyone who has the drive can read the
backups. They hold the people's names and the hashes of codes, sessions and the Admin password, which give no access
   (SPEC-004 NFR-402). Keep the drive at home. It stays unencrypted when Milestone 4 adds photos
([SPEC-005](../specs/005-photo-upload/spec.md) §6, decided 2026-12-14); real photos wait for the backup in Google
Drive ([SPEC-006](../specs/006-google-drive-backup/spec.md)), which does not exist yet. From Slice 4,
the drive also holds the original photos in the backup folder.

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
2. Create two checks, and confirm that each has the **email** integration on:

   | Name | Period | Grace time |
   |---|---|---|
   | `site` | 5 minutes | 10 minutes |
   | `backup` | 7 days | 1 day |

   The `backup` check emails you when no backup was made for 8 days, as a reminder to run one.
3. Keep both ping addresses for Step 7. They are secrets.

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

2. Run the backup, and confirm that a new file appears in `<backup-folder>`. Do the same before each release and at
   least weekly:

   ```powershell
   C:\FamilyMemories\backup.ps1 -Destination '<backup-folder>'
   ```

3. At Healthchecks.io, both checks must be green within 10 minutes.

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

**Release:** choose a commit of `main` with green CI, then:

```powershell
C:\FamilyMemories\release.ps1 <sha> -BackupDestination '<backup-folder>'
```

It backs up the database and original photos, applies any migration, starts the version and checks it. If a step fails, it says which one
and stops. The running version is at `https://<custom-domain>/version.json`.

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
| The server is dead | Section 2 on another computer, then Section 5. In Step 4 the folder already exists: keep it, but do not use it yet. **Make the releases of Step 9 with a new, empty folder as `<backup-folder>`,** for example `E:\FirstRelease`: the new database is empty, and the real folder would stop the release. Use the real folder in Section 5 and from then on, then delete the other one |
| The backup says that the clock is wrong, or that the database lists no photos | See below |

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
    function Test-Original($file) {
        try { (Get-FileHash -LiteralPath $file -ErrorAction Stop).Hash -eq $sha256 } catch { $false }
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
- **It says `No copy on the drive matches the database`:** the original is lost. Only now ask the person who uploaded it
  whether they still have the photo, and to delete it on the site and upload it again. Deleting it also removes the
  version that the site still shows. If they no longer have the photo, save that version first.

A warning that a photo `was deleted during the backup, before it was ever copied` needs no action.

### The backup stops before it has made a backup

| Message | Action |
|---|---|
| `The clock of this computer is wrong, or was wrong before` | Correct the clock of Windows. If the clock is right, the named file has a wrong date: move it out of the backup folder. Then run the backup again |
| `The database lists no photos, but the drive has originals` | **Every photo really was deleted on the site,** for example the invented ones after a test: run the command below once. **Anything else,** such as a new or repaired server: do not run it. Restore first (Section 5) |

```powershell
C:\FamilyMemories\backup.ps1 -Destination '<backup-folder>' -AllPhotosDeleted
```

It moves the originals on the drive to `photos\deleted`, where they are kept as in Step 4. Then repeat the release, if
one had stopped.

## 5. Restore the database and photos

A backup is restored into a **new** database beside the current one, so a mistake destroys nothing.

1. Choose the backup file on the drive. **After a failure, choose one from before it:** the newest can be of a database
   that was already empty or damaged. Copy it into the database container:

   ```powershell
   cd C:\FamilyMemories
   $file = Read-Host 'Full path of the backup file'
   docker compose cp $file db:/tmp/restore.dump
   docker compose exec db createdb -U family_memories_admin family_memories_restored
   docker compose exec db pg_restore -U family_memories_admin --exit-on-error -d family_memories_restored /tmp/restore.dump
   ```

2. Open the restored database and check that it lists the migrations, and later the data you expect:

   ```powershell
   docker compose exec db psql -U family_memories_admin family_memories_restored
   ```

   ```sql
   SELECT * FROM "__EFMigrationsHistory";
   \dt
   \q
   ```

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
       function Test-Original($file, $sha256) {
           try { (Get-FileHash -LiteralPath $file -ErrorAction Stop).Hash -eq $sha256 } catch { $false }
       }
       $lost = @()
       foreach ($row in $rows) {
           $path, $sha256 = $row -split ' '
           $original = Join-Path $target $path
           if (Test-Original $original $sha256) { continue }
           $good = $copies | ForEach-Object { Join-Path $_ $path } | Where-Object { Test-Original $_ $sha256 } | Select-Object -First 1
           if ($null -ne $good) {
               if (Test-Path -LiteralPath $original) {
                   Rename-Item -LiteralPath $original "$(Split-Path -Leaf $original).damaged-$(Get-Date -Format yyyyMMddHHmmss)"
               }
               Copy-Item -LiteralPath $good -Destination $original
           }
           if (-not (Test-Original $original $sha256)) { $lost += $path }
       }
       if ($lost.Count -gt 0) { throw "No good original for $($lost.Count) of $($rows.Count) photos: $($lost -join ', ')" }
       "All $($rows.Count) originals match the restored database."
   }
   ```

   If it says that the backup lists no photos, delete the restored database as in item 4, and start again with an earlier
   backup. If it names photos, try an older copy of the drive if you have one. Continue without them only if you accept
   that they are lost.

   Originals from later dumps can still be on disk. The restored site only shows photos in its database. On startup
   the worker rebuilds missing WebPs. Those photos show as **Đang xử lý** until they are ready.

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
| C-11 | Healthchecks.io | `site` and `backup` green, email on |
| C-12 | Task Scheduler | Health ping every 5 minutes, last result `0x0`; no task `Family Memories - Backup`. Another result means the site was not healthy or the ping did not reach Healthchecks.io |
| C-13 | `<backup-folder>` | The newest backup file is less than 8 days old; at most 30 backup files |
| C-14 | `/version.json` | The commit you released |
| C-15 | Database role `family_memories_app` | Cannot create a table |
| C-16 | Photo uploads | Use invented photos until the backup in Google Drive has been restored once as a test (SPEC-005 NFR-506, SPEC-006 AT-608) |
| C-17 | Photo folder > Properties > Security | Same protection as C-05. Docker can write to the mounted folder |
| C-18 | Photo disk and backup drive | Both have space for at least one more year of original photos (about 40–60 GB) |

## 7. Remove everything

> **Warning: this permanently deletes the database.** Keep the backup drive until you are certain.

1. In Cloudflare, delete the route, the tunnel, the DNS record of `<custom-domain>` and the redirect rule.
2. Run `C:\FamilyMemories\install-tasks.ps1 -Remove`, and delete the two Healthchecks.io checks.
3. Run `docker compose -f C:\FamilyMemories\compose.yml down --volumes`.
4. Delete `C:\FamilyMemories`.

## 8. Sources

Read 2026-12-10:
[create a tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) ·
[redirect rules](https://developers.cloudflare.com/rules/url-forwarding/) ·
[Docker Desktop settings](https://docs.docker.com/desktop/settings-and-maintenance/settings/) ·
[Healthchecks.io checks](https://healthchecks.io/docs/configuring_checks/) ·
[PostgreSQL image](https://hub.docker.com/_/postgres)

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
