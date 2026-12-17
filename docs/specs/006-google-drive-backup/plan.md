# SPEC-006 — Technical Plan: Backup to Google Drive

> **Source of truth:** [spec.md](spec.md) — SPEC-006 v1.0.0, approved 2026-12-17  
> **Status:** **Approved v1.0.0** — 2026-12-17, project maintainer (stated in session); v1.0.1 approved the same day, with the tasks; v1.0.2 approved 2026-12-17 (issue #121)  
> **Version:** 1.0.2  
> **Last updated:** 2026-12-17

## 1. How it works

```text
backup.ps1 (by hand, or as a step of release.ps1)
   database + photos ──> <backup-folder> on the external drive ──> ping "backup"
                              │  writes last-backup.json only when everything succeeded
                              v
cloud-backup.ps1 ── rclone ──HTTPS──> Google Drive, one private folder
   1 copy what is missing            photos/yyyy/MM/<id>.<ext>
   2 compare every checksum          family-memories-<date>-<time>.dump  (newest 30)
   3 remove what has expired
   4 check the free space ──> ping "cloud"
```

Google Drive receives only what the external drive already holds and has checked. A problem there never reaches back:
`cloud-backup.ps1` changes nothing on the external drive except its own lock file.

## 2. Plan decisions

Decided by the maintainer on 2026-12-17.

| ID | Decision | Why, and what was not chosen |
|---|---|---|
| DEC-601 | **rclone** (1.76.1, MIT licence) makes the copy. It is one Windows program in `C:\FamilyMemories\rclone`, with a fixed version whose SHA-256 is checked at installation. | It continues after interruptions, limits its speed, refuses to overwrite, and reads the SHA-256 that Google Drive computes. *Google Drive for desktop* mirrors deletions and damage too, cannot be limited to one folder, and does not report a result to a script. Our own program against Google's API would be more code to maintain. This is the one new program on the server (SPEC-003 NFR-304). |
| DEC-602 | **The server may use only files that it created** (Google's permission `drive.file`), through the maintainer's **own Google Cloud client** in **Personal mode**. | With this permission, rclone cannot see the maintainer's other files or Gmail (NFR-604). Our own client is necessary: rclone's shared one stops working during 2026. In Personal mode only the account that made the client can use it, nothing is published or verified, and the 7-day limit of test clients does not apply. A published client was tried first on 2026-12-17: Google did not allow publishing it as it was. Google also ends access unused for six months, which a weekly copy prevents. If access ends for any reason, the copy fails and alerts. |
| DEC-603 | **Google Drive has one flat `photos` folder,** without `originals` and `deleted`. An original stays there as long as the external drive has it in either place. | The content of a photo never changes, so nothing ever needs to be moved or replaced in Google Drive. The retention stays the one of SPEC-005 DEC-503. |
| DEC-604 | **Only a backup that fully succeeded is copied.** `backup.ps1` then writes `last-backup.json`, with the name and checksum of the dump and the path, size and checksum of each photo in it. | The script can check Google Drive against the **database's** checksums without opening the dump, and knows that the external drive is healthy (FR-606). |
| DEC-605 | **Files expire only when the external drive holds all of the newest 30 dumps in Google Drive.** Otherwise nothing is removed. Removed files go to Google Drive's trash, where Google deletes them after 30 days. | A new, empty, wrong or replaced backup folder then never empties Google Drive. After a new drive, removal starts again by itself once 30 new backups exist. The trash gives 30 days to undo a mistake. |
| DEC-606 | **`backup.ps1` starts the copy at its end; `release.ps1` starts it as its last step,** also when a later step of the release failed. A failed copy is a warning in a release. | The release does not wait for an upload before it installs the version (FR-608). There is no new scheduled task. |
| DEC-607 | **The external drive is unplugged between backups.** | `drive.file` also allows deleting the backup's files for good, and Google has no upload-only permission. Someone who controls the server could therefore erase Google Drive **and** a connected drive. An unplugged drive is out of reach. This costs nothing and answers OQ-605 better than a second cloud copy. It also removes most of SPEC-003 R-303. |
| DEC-608 | **The upload uses at most 1 MiB/s** (about 8 Mbit/s) until the home's upload speed is known. The runbook then sets about half of the measured speed. | The rest is for the family (NFR-607). At this speed, a normal week (about 1.2 GB) takes about 20 minutes, and a first year of 60 GB about 16 hours; the copy may be stopped and continued. Resolves OQ-604 once the speed is measured. |
| DEC-609 | **A third Healthchecks.io check, `cloud`:** period 7 days, grace 1 day. | Separate from `backup` (FR-607), with the service already in use. |

DEC-601, DEC-602, DEC-605 and DEC-607 resolve OQ-605.

## 3. Files and settings

| Where | What |
|---|---|
| `C:\FamilyMemories\cloud-backup.ps1` | The new script, in `infra/home-server/` |
| `C:\FamilyMemories\rclone\rclone.exe` | Installed by the runbook; the SHA-256 of its download is in the runbook |
| `secrets\rclone.conf` | The Google client, its access token and the ID of the backup folder. Protected like the other secrets (C-05). rclone must be able to write to it |
| `secrets\ping-cloud` | The address of the `cloud` check |
| `.env`, line `FM_CLOUD_UPLOAD_LIMIT` | Optional upload limit, for example `2M`; default `1M`, in MiB/s |
| `<backup-folder>\last-backup.json` | Written by `backup.ps1` (DEC-604): photo IDs, sizes and checksums, no names |
| Google Drive, the backup folder | `photos\`, the dumps, and an empty marker file `family-memories-backup` |

The backup folder is made by `cloud-backup.ps1 -Setup`, because the server can only use folders that it created. The
script finds it by its ID, so renaming it does no harm. If the marker is missing, for example because the folder is in
the trash, the script stops.

**Never copied:** anything whose name is not a dump or an original as the backup writes them. The folder `secrets`, the
maintainer's own files on the drive and `last-backup.json` are therefore never uploaded (NFR-605).

## 4. The copy, step by step

`cloud-backup.ps1 -Source '<backup-folder>'` can also be run by hand, for example after a lost connection.

1. Stop if `rclone.conf` is missing, with a message that the copy is not set up. `backup.ps1` and `release.ps1` then only
   warn, so that a new server can be released before Step 14 of the runbook.
2. Take the lock `.cloud.lock`, so two copies never run together. It is not the lock of the backup: a long first upload
   must not stop a backup or a release.
3. Read `last-backup.json`. Stop if it is missing, or if a newer dump exists: the last backup did not fully succeed.
   Compare the dump with its checksum.
4. Check the marker in Google Drive.
5. **Copy the photos,** from `photos\originals` and then each `photos\deleted\<date>`, into the one folder `photos`. rclone
   runs with `--immutable` and `--no-update-modtime`: a file already there is never replaced, and
   one with different content is an error that names its path, which holds the photo's ID (FR-604). Files already there
   are skipped by size and date. An upload that is cut off leaves no file, and the next run sends it again (FR-603).
6. **Copy the dumps** that are missing, after the photos, so a dump in Google Drive always has its photos.
7. **Compare.** Ask Google Drive for the list of its files with size and SHA-256. Every photo in `last-backup.json` must
   be there with the database's checksum, and the new dump with its own. Files uploaded in this run that are not in that
   list are compared with the file on the external drive. If Google has no SHA-256 for a file, it is downloaded and
   computed. Any difference fails the copy (FR-602).
8. **Remove what has expired,** only if every step above succeeded, DEC-605 allows it, and `last-backup.json` has not
   changed since step 3:
   - dumps that are not among the newest 30;
   - photos that the external drive has neither in `originals` nor in `deleted`.

   If DEC-605 does not allow it, say so and continue. Only names written by the backup are ever removed.
9. **Free space:** if less than 100 GB is free, the copy is kept but the script fails with that message (FR-609).
10. Send the `cloud` ping. Any failure above sends the failure ping instead.

**A backup running at the same time** can move or erase files on the drive that are being copied. The copy then fails
safely, and is run again.

**Messages** name photo IDs, dump names and reasons. rclone writes to a temporary log, which the script reads and deletes.
The script never prints the account, the folder's ID or the contents of `rclone.conf` (NFR-606).

## 5. Changes to the existing scripts

- **`backup.ps1`:** after a full success, writes `last-backup.json` through a temporary file, sends its own ping as today,
  and then starts the copy. `-NoCloudCopy` leaves it out. If the copy fails, the script says that the backup on the
  drive is good and the copy to Google Drive is not.
- **`release.ps1`:** backs up with `-NoCloudCopy`, and starts the copy after the last step if that backup had succeeded.
  The result of the release does not depend on it. The maintainer may stop the copy with Ctrl+C and run it later.
- **`init-secrets.ps1`** does not change. It refuses to run on a server that already has secrets, so `cloud-backup.ps1 -Setup`
  asks for the `cloud` ping address instead.

The rules of SPEC-005 for the external drive do not change.

## 6. Setup (runbook, new Step 14)

Done once by the maintainer, about half an hour:

1. Turn on 2-Step Verification, and keep recovery codes **outside the house** (NFR-602, NFR-603).
2. On Google Cloud's Personal mode page, create a new project with a client of type *Desktop app*, and turn on the Google
   Drive API in it. `-Setup` asks for the permission `drive.file` only.
3. Install rclone and compare its checksum.
4. Create the `cloud` check.
5. Run `cloud-backup.ps1 -Setup`. It asks for the client and the address of the check, opens Google's sign-in in the
   browser, stores the access in `secrets\rclone.conf`, and makes the private folder with its marker. Run again, it renews
   the sign-in and keeps the same folder.
6. Run the first copy.

**Withdrawing access:** remove the client under the Google account's third-party connections, then delete
`secrets\rclone.conf`. The password does not change, and the files stay.

**Checklist, Section 6 of the runbook:** C-11 also names `cloud`; C-16 waits for AT-608, as today. New: C-19, the Google
Drive folder is not shared; C-20, 2-Step Verification is on and the recovery codes are outside the house; C-21, the
external drive is unplugged (DEC-607); C-22, the client's user type is *Personal*, and the server's
sign-in in `rclone.conf` has only `drive.file`.

## 7. Restore from Google Drive alone (runbook, new part of Section 5)

**What is needed, and from where:** a Windows computer; the repository and the image from GitHub, both public; the Google
account with recovery codes; and access to the accounts of Cloudflare, Healthchecks.io and the email. The database
passwords are made new by `init-secrets.ps1`. Nothing from the old server is needed.

1. Set up the server by Section 2, with a new, empty backup folder for the first release, as for any replaced server. Do
   not do Step 14 yet, so the empty database is not copied.
2. Install rclone. Make a **second** Personal mode client, and sign in with **read-only** access in a separate, temporary
   settings file. This does not depend on the server's client, and cannot damage the copy. It can read the whole Google
   Drive, so it is removed in item 5. Removing it does not affect the server's client.
3. Download the chosen dump and `photos` into `<folder>`, with the photos in `<folder>\photos\originals`. This is the layout
   of the external drive.
4. Continue with Section 5 as it is: it restores, compares every original with the restored database, closes old access
   and starts the site (FR-611).
5. Withdraw the access of the second client and delete its settings file. Then do Step 14 with a **new** Google
   Drive folder, and keep the old one until the new copy has succeeded.

Without rclone, the same files can be downloaded from the Google Drive website.

## 8. Tests

**This workstation is also the live server.** The rules of SPEC-005 plan §9 apply: copies of the scripts with replaced
names, temporary folders, a separate Compose project and invented photos. No test uses `C:\FamilyMemories`, E:, the
production containers, the scheduled tasks or the real Google Drive folder.

- **T-1, first:** the maintainer makes the Google client, and a **test folder** is used to prove what this plan takes from
  documentation: `drive.file` can create, list, read checksums, trash and report free space; it cannot see another file
  of the account; an interrupted upload leaves no file. If one fails, the plan is changed before anything else is built.
- **Automated, in Windows PowerShell 5.1,** with a local folder in place of Google Drive, so no account is needed (NFR-609).
  They are committed, and run in a new CI job on Windows:
  - first copy, second copy without uploads, continuing after an interruption (AT-601, AT-602);
  - a file altered on the way, and an altered original on the external drive (AT-602, AT-603);
  - retention with 31 dumps and an expired photo; foreign files stay (AT-604);
  - nothing is removed for a failed backup, or an empty, missing, wrong or new backup folder (AT-604);
  - pings for success and failure; the external backup and the release are unaffected (AT-605); low space (AT-606);
  - no secret, account or folder ID in the output (AT-609); paths with spaces and Vietnamese letters.
- **The existing 29 checks of `backup.ps1` and `release.ps1`** are committed too and run in the same job, because both change.
- **With Google, by the maintainer:** AT-607, the restore test AT-608 in a separate Compose project, and AT-610 while a large
  invented file set is uploading.

## 9. Traceability

| Requirement | Design | Evidence |
|---|---|---|
| FR-601 … FR-604 | DEC-601, DEC-603, DEC-604, §4 | AT-601 … AT-603 |
| FR-605, FR-606 | DEC-603 … DEC-605, §4 step 8 | AT-604 |
| FR-607, FR-608 | DEC-606, DEC-609, §5 | AT-605 |
| FR-609 | §4 step 9 | AT-606 |
| FR-610, FR-611 | §6, §7 | AT-608 |
| NFR-601 … NFR-604 | DEC-602, §6 | AT-607 |
| NFR-605, NFR-606 | §3, §4 | AT-609 |
| NFR-607, NFR-608 | DEC-608; rclone uses HTTPS | AT-610 |
| NFR-609 | §8 | AT-611 |
| NFR-610 | §6 (C-16), §7 | AT-608 |

## 10. Risks

| ID | Risk | Response |
|---|---|---|
| R-601 | Someone who controls the server erases the copy in Google Drive | DEC-607. Remaining risk: an attack while the external drive is connected |
| R-602 | Google ends the server's access without notice | The copy fails and alerts; run `-Setup` again. The files stay |
| R-603 | Google changes or ends Personal mode | The copy fails and alerts. The alternative is a published client, which needs a home page and a privacy page |
| R-604 | A damaged file on the external drive keeps its size and date, so the copy does not notice it | It never replaces the good file in Google Drive, which is compared with the database every time |
| R-605 | A fault in the script removes too much | DEC-605, the trash for 30 days, and the tests of §8 |
| R-606 | The maintainer forgets to plug the drive in | The backup fails at once, or the reminder comes after 8 days, as today |
| R-607 | The first upload is slow or stops | It continues; the limit can be raised at night. Invented photos until AT-608 keep it small |
| R-608 | rclone needs a security update | A new version and checksum arrive by pull request; the runbook says how to replace the program |

## 11. References

Checked 2026-12-17.

- rclone with Google Drive, its own client and permissions: <https://rclone.org/drive/>; release 1.76.1:
  <https://github.com/rclone/rclone/releases/tag/v1.76.1>
- Google Drive permissions: <https://developers.google.com/workspace/drive/api/guides/api-specific-auth>; deleting for good
  with `drive.file`: <https://developers.google.com/workspace/drive/api/reference/rest/v3/files/delete>
- When access expires: <https://developers.google.com/identity/protocols/oauth2>; Personal mode:
  <https://support.google.com/cloud/answer/15549945>
- Trash, 30 days: <https://developers.google.com/workspace/drive/api/guides/delete>

## 12. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-17 | 0.1.0 | First draft. |
| 2026-12-17 | 1.0.0 | **Approved** by the project maintainer, including unplugging the external drive between backups (DEC-607). |
| 2026-12-17 | 1.0.1 | Found while writing the tasks: `-Setup` asks for the `cloud` ping address, because `init-secrets.ps1` cannot run on the existing server (§5, §6); the existing 29 checks are committed (§8). No decision changes. **Approved** by the project maintainer. |
| 2026-12-17 | 1.0.2 | From T6-101: the Google client uses Personal mode instead of being published (DEC-602, §6, R-603), and a restore uses a second client (§7). **Approved** by the project maintainer. |
