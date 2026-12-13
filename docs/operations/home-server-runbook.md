# Home Server Runbook

> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-10 (stated in session, issue #60); v1.0.1 matches the scripts (issue #65); **v1.1.0 approved 2026-12-11** (issue #77); **v1.2.0 approved 2026-12-13** (issue #66); v1.2.1 is approved when the maintainer merges the pull request of issue #78  
> **Implements:** [SPEC-003](../specs/003-home-server-deployment/spec.md) FR-301, FR-302, FR-304, FR-305, FR-315 and its
> [plan](../specs/003-home-server-deployment/plan.md); [SPEC-004](../specs/004-family-access/spec.md) FR-401, NFR-410  
> **Last updated:** 2026-12-13

Sets up the Family Memories server, releases a version, and restores the database. Its scripts are in
[`infra/home-server/`](../../infra/home-server/).

- Follow the steps in order, on the server. Commands run in **PowerShell**, opened normally unless a step says
  **as administrator**. It is included in Windows.
- The scripts and the restore of Section 5 were tried on a development computer. The other steps have not been run yet.
- **[verify]** marks a label that the official documentation did not confirm. Correct it when you try the step.
- **This repository is public.** Never put a password, a token, the real domain or a screenshot showing one here, in an
  issue or in a pull request.

## 1. Before you start

| You need | Notes |
|---|---|
| The server | Windows 11 Pro, your own account with administrator rights |
| An external drive | **Step 4 erases it** |
| A Cloudflare account | It already manages the DNS of the parent domain |
| A password manager | For the BitLocker recovery key and the Section 1 values |

`<custom-domain>` is the public address of the site. `<sha>` is the full 40-character SHA of a commit.

## 2. Set up the server

### Step 1 — Prepare Windows

1. Install every Windows update, then restart.
2. **Settings > System > Power**: never sleep while plugged in. **[verify]**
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

Repeat item 2 whenever a release changes `infra/home-server/`. It does not touch the secrets.

### Step 4 — Prepare the backup drive

> **Warning: this erases the drive.** Check that it holds nothing you need.

1. In File Explorer, right-click the drive **> Format**: file system **NTFS**, volume label **`FM-BACKUP`**. The backup
   finds the drive by this label, so the drive letter does not matter.
2. Right-click the drive **> Turn on BitLocker**. Use a password, and save the **recovery key in the password manager**:
   without it, the backups cannot be opened on a new server.
3. When encryption finishes, right-click **> Manage BitLocker > Turn on auto-unlock**.

#### Deviation: a folder on a drive that is not prepared

Used on the server since 2026-12-13 (issue #66). It does **not** meet FR-314 (a backup at least daily), T3-301, T3-401,
C-12 or C-13, which stay open.

The drive is not formatted, renamed or encrypted, and backups are run by hand into `<backup-folder>`, a folder on it.
Consequences:

- Anyone who has the drive can read the backups.
- If Windows gives the drive another letter, `<backup-folder>` must be changed.
- A day without a backup loses that day if the database is lost.

```powershell
# Back up, with Docker running
C:\FamilyMemories\backup.ps1 -Destination <backup-folder>

# Release
C:\FamilyMemories\release.ps1 <sha> -BackupDestination <backup-folder>
```

In Step 10, remove the nightly backup task after creating the tasks, because without the labelled drive it fails:

```powershell
C:\FamilyMemories\install-tasks.ps1
Unregister-ScheduledTask -TaskName 'Family Memories - Backup' -Confirm:$false
```

Run these again after any later run of `install-tasks.ps1`. In Healthchecks.io, set the period of `backup` to how often
you back up.

### Step 5 — Create the alerts

1. Create a free account at [Healthchecks.io](https://healthchecks.io) with the email that must receive alerts.
2. Create two checks, and confirm that each has the **email** integration on:

   | Name | Period | Grace time |
   |---|---|---|
   | `site` | 5 minutes | 10 minutes |
   | `backup` | 1 day | 6 hours |

3. Keep both ping addresses for Step 7. They are secrets.

### Step 6 — Create the tunnel

The server may already run `cloudflared` for other sites. Leave it as it is, and create a **new** tunnel here: with the
token of an existing tunnel, Cloudflare could send that tunnel's requests to this connector.

In the Cloudflare dashboard:

1. **Networking > Tunnels > Create a tunnel**, name `family-memories`, then **Create Tunnel**.
2. The page shows an install command. **Do not run it.** Copy only the **token**, the long text at its end, into the
   password manager. Anyone who has it can take over the address of the site.
3. Leave this page; the tunnel connects in Step 8. **[verify]**

### Step 7 — Create the secrets

```powershell
C:\FamilyMemories\init-secrets.ps1
```

It asks for `<custom-domain>`, the tunnel token and the two ping addresses, creates the database passwords, and stores
everything in `C:\FamilyMemories\secrets`. From then on, only your account and administrators can open
`C:\FamilyMemories`. What you type for the token and the ping addresses stays hidden. It refuses to overwrite
existing secrets: new database passwords would no longer match the database.

### Step 8 — First release

1. Run this. It skips the check of the public address, which does not exist yet, and must end with `Released`:

   ```powershell
   C:\FamilyMemories\release.ps1 <sha> -SkipPublicCheck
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
5. Run `C:\FamilyMemories\release.ps1 <sha>`, this time with the check. It must end with `Released`. If every attempt
   says `not ready yet` and the name does not resolve, the route of item 3 was not saved.

### Step 9 — Redirect HTTP to HTTPS

In the Cloudflare dashboard, open the parent domain **> Rules > Redirect Rules > Create rule** **[verify]**:

| Field | Value |
|---|---|
| Name | `family-memories-https` |
| When | **Custom filter expression**, not **Wildcard pattern**: `(http.host eq "<custom-domain>" and not ssl)` |
| Then | Dynamic: `concat("https://", http.host, http.request.uri.path)`, status **301**, preserve query string |

Do **not** turn on *Always Use HTTPS*: it would change every site of the parent domain.

### Step 10 — Turn on the backup and the alerts

1. Create the two scheduled tasks:

   ```powershell
   C:\FamilyMemories\install-tasks.ps1
   ```

2. Run the backup once, and confirm that a file appears on the drive:

   ```powershell
   C:\FamilyMemories\backup.ps1
   ```

3. At Healthchecks.io, both checks must be green within 10 minutes.

### Step 11 — Prove it

1. On a phone with Wi-Fi **off**, open `https://<custom-domain>`.
2. Do the restore drill of Section 5.
3. Complete the checklist of Section 6.

### Step 12 — Create the Admin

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
C:\FamilyMemories\release.ps1 <sha>
```

It backs up the database, applies any migration, starts the version and checks it. If a step fails, it says which one
and stops. The running version is at `https://<custom-domain>/version.json`.

| Problem | Action |
|---|---|
| The new version is broken | `release.ps1 <previous-sha>`. Do not touch the database: the previous version works with the new schema |
| A migration is wrong, data intact | Release a corrective migration |
| Data is lost or damaged | Section 5 |
| The Admin's username or password is forgotten | Step 12, item 1, with new ones. It signs the Admin out on every device; the family notices nothing |
| The server is dead | Section 2 on another computer, then Section 5. Skip the format in Step 4: unlock the drive instead |

## 5. Restore the database

A backup is restored into a **new** database beside the current one, so a mistake destroys nothing.

1. Choose the backup file on the drive and copy it into the database container:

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

3. **If this is a drill,** delete the copy and stop here:

   ```powershell
   docker compose exec db dropdb -U family_memories_admin family_memories_restored
   docker compose exec -u root db rm /tmp/restore.dump
   ```

4. **If this is a real recovery,** stop the application and open the restored database:

   ```powershell
   docker compose stop app
   docker compose exec db psql -U family_memories_admin family_memories_restored
   ```

   > **Warning: do not skip this.** The backup also brings back old access: people revoked, links replaced and an Admin
   > password changed after it was made. The site does not show which links are old. So this closes **all** access, and
   > item 7 gives it again.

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

5. Swap the databases. The damaged one is kept:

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
   docker compose start app
   ```

6. Confirm that `https://<custom-domain>/api/health/ready` answers.
7. Give access again:

   1. Run `C:\FamilyMemories\set-admin.ps1` and choose a **new** password.
   2. Sign in at `https://<custom-domain>/admin`. On the page **Thành viên**, everyone is **Đã thu hồi**.
   3. For each person who should have access today, choose **Cho vào lại** and send them the new link. Leave out anyone
      you had revoked, and add again anyone added after the backup.

8. Look at the site. Delete `family_memories_damaged` only when you are certain.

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
| C-12 | Task Scheduler | Health ping every 5 minutes; backup daily at 03:00; last result `0x0` |
| C-13 | Backup drive | BitLocker on; the newest file is less than 30 hours old; at most 30 files |
| C-14 | `/version.json` | The commit you released |
| C-15 | Database role `family_memories_app` | Cannot create a table |
| C-16 | Database | No real family data before Milestone 3 (NFR-301) |

## 7. Remove everything

> **Warning: this permanently deletes the database.** Keep the backup drive until you are certain.

1. In Cloudflare, delete the route, the tunnel, the DNS record of `<custom-domain>` and the redirect rule.
2. Delete the two scheduled tasks and the two Healthchecks.io checks.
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
