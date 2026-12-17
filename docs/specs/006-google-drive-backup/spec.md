# SPEC-006 — Backup to Google Drive

> **Project:** Family Memories  
> **Milestone:** none; comes after Milestone 4 and before real family photos  
> **Status:** **Approved** — 2026-12-17, project maintainer (stated in session)  
> **Version:** 1.0.0  
> **Created:** 2026-12-17  
> **Specification owner:** Project maintainer  
> **Decision basis:** maintainer decisions in session, 2026-12-17 (§2); [ADR-003](../../adr/ADR-003-home-server-deployment.md) decision 3

## 1. Intent

Keep a third copy of the database and the original photos **outside the house**, in the maintainer's Google Drive, so
that a fire, a theft or a power surge cannot destroy every copy. Real family photos can be used only after a restore
from Google Drive alone has worked once.

This specification defines observable outcomes. The tool, its settings and the schedule belong in `plan.md`.

## 2. Context

Decided by the maintainer on 2026-12-17:

- The backup outside the house goes to the maintainer's **Google Drive, which has 5 TB**.
- **Family Memories does not encrypt it** before uploading. The accepted risk is in §6.
- **Real family photos wait** until this backup has been restored once as a test.

Today, the maintainer runs the backup by hand, before each release and at least weekly (SPEC-003 FR-314). It writes
the newest 30 database dumps and the originals to a folder on the external drive, checks each new original against the
database, and keeps a deleted original until it is older than the oldest dump (SPEC-005 plan DEC-503). **This backup
stays as it is.** This specification adds a copy of its result.

| Earlier decision | Becomes |
|---|---|
| The backup outside the house must be encrypted (SPEC-005 §2, §6, OQ-508; Product Requirements PRV-04, OQ-P15; Technical Design SEC-07; SPEC-003 plan OQ-307; runbook Step 4, C-16) | It is in the maintainer's Google Drive, not encrypted by Family Memories |
| Photos stay on the home server and its drive (PRV-04, SEC-07) | Also in the maintainer's Google Drive |
| When the backup outside the house is made is open (SPEC-005 OQ-515) | Resolved by this specification |
| Real photos wait until a backup outside the house exists (SPEC-003 NFR-307, SPEC-005 NFR-506) | Unchanged, and met only when AT-608 passes |

**Size:** at about 40–60 GB of originals a year (QLT-01a), 5 TB is far more than enough, but Gmail, Google Photos and
the maintainer's own files share it.

**Google's rules, checked 2026-12-17** (references in §11): an account over its storage limit cannot upload, and after
two years over the limit its content can be deleted. Ending the paid plan reduces the storage to 15 GB. The documented
Google Workspace limit is 750 GB of uploads a day, far above what is needed here.

## 3. User stories (prioritized)

### US-601 — A copy outside the house (P1)

As the maintainer, I want each backup to reach Google Drive as well, so that losing everything in the house does not
lose the photos.

1. **Given** a successful backup to the external drive, **when** the copy to Google Drive finishes, **then** Google Drive
   holds that database dump and every original it lists.
2. **Given** originals already in Google Drive, **when** the next copy runs, **then** they are not uploaded again.
3. **Given** the internet connection drops during a copy, **when** the copy runs again, **then** it continues with what is
   missing, and no incomplete file counts as a copy.

### US-602 — Know when it stops working (P1)

As the maintainer, I want an alert when the copy fails or is forgotten, because I would not notice by myself.

1. **Given** a copy that failed, or none for a week, **when** monitoring runs, **then** I am alerted, and can tell this
   apart from a failed backup to the external drive.

### US-603 — Restore after losing the house (P1)

As the maintainer, I want to restore the site from Google Drive alone.

1. **Given** only a replacement computer, the repository and my Google account, **when** I follow the runbook, **then** the
   database and every original it lists are back.

### US-604 — Keep the copy private (P1)

As a family member, I want my photos in Google Drive to be open to the maintainer only.

1. **Given** the backup folder, **when** its sharing is checked, **then** nobody but the maintainer has access and no link
   opens it.
2. **Given** a photo deleted on the site, **when** its retention has passed, **then** it is also removed from Google Drive.

## 4. Functional requirements

| ID | Requirement | Story |
|---|---|---|
| FR-601 | After each successful backup to the external drive, its database dump and the originals that Google Drive does not have yet MUST be copied to one backup folder in the maintainer's Google Drive. Renditions MUST NOT be copied. | US-601 |
| FR-602 | Each uploaded file MUST be checked against its source before it counts as copied. An incomplete or different file MUST NOT count, and MUST make the copy fail. | US-601 |
| FR-603 | An interrupted copy MUST be able to continue without uploading finished files again. | US-601 |
| FR-604 | An original already in Google Drive MUST NOT be replaced by a file with different content. Such a difference MUST make the copy fail and name the photo by its ID. | US-601 |
| FR-605 | Google Drive MUST keep the same 30 database dumps as the external drive, and a deleted original as long as the external drive does. Files past this retention MUST be removed from Google Drive, and only files of the backup itself. | US-601, US-604 |
| FR-606 | If the external drive's backup failed, or its folder is missing or unexpectedly empty, nothing in Google Drive MUST be removed. | US-601 |
| FR-607 | A failed copy, or no successful copy for a week, MUST alert the maintainer, separately from the alert of the external drive. | US-602 |
| FR-608 | A failed copy MUST NOT undo or invalidate the backup on the external drive, and MUST NOT stop a release. | US-602 |
| FR-609 | The maintainer MUST be alerted before Google Drive is full, while at least 100 GB is still free. | US-602 |
| FR-610 | The runbook MUST describe how to set up the copy, withdraw its access, and restore the database and the originals from Google Drive without the server or the external drive. It MUST list everything else that is needed and where it comes from. | US-603 |
| FR-611 | A restore from Google Drive MUST check every original against the checksum in the restored database, and MUST close old access as the existing restore does (runbook Section 5). | US-603 |

## 5. Nonfunctional and security requirements

| ID | Requirement |
|---|---|
| NFR-601 | **Private folder:** the backup folder is never shared, with a person or by link. The runbook's settings checklist checks this. |
| NFR-602 | **Protected account:** the Google account uses 2-Step Verification, and nobody but the maintainer can sign in to it. Sharing the storage plan with family members is allowed. |
| NFR-603 | **The account survives the loss of the house:** the maintainer can sign in without any device or paper kept there, for example with recovery codes stored elsewhere. |
| NFR-604 | **Least privilege:** the server's access reaches only the files the backup created, not the maintainer's other files or Gmail. It can be withdrawn without changing the account's password. |
| NFR-605 | **Secrets:** the server's access to Google Drive is stored like the other secrets (SPEC-003 FR-311). No secret of the server is copied to Google Drive. |
| NFR-606 | **Public repository:** the Google account, folder addresses and file IDs never appear in Git, issues, CI logs or screenshots. Logs name photo IDs only (SPEC-005 NFR-504). |
| NFR-607 | **The site stays usable** while a copy runs: readiness stays healthy, and the family can open and upload photos. |
| NFR-608 | **Connections are encrypted** on the way to and from Google. |
| NFR-609 | **Tests never touch** the production backup, the production containers or the real backup folder in Google Drive. They use invented photos, and automated tests need no Google account. |
| NFR-610 | **No real family photos** on the server or in Google Drive until AT-608 passes and the maintainer has told the family that their photos are also stored with Google, not encrypted by Family Memories. The other conditions in the [SPEC-005 verification report](../005-photo-upload/verification.md) §6 also remain. |

## 6. Accepted risk

**Family Memories does not encrypt the copy.** Google encrypts stored files itself but holds the keys, so:

- Google can read the files, and so can anyone who gets into the maintainer's account.
- They would see every original, with its **location data** (CAP-02), and the database: the people's names and the hashes
  of codes, sessions and the Admin password. A hash gives no access by itself, but a weak Admin password could be guessed
  from it.

NFR-601 to NFR-604 reduce this risk; they do not remove it. Encrypting later is possible, but needs a new version of
this specification and a fresh upload.

**Google can close or lock an account,** and automatic checks of its content can be wrong. The server and the external
drive therefore stay the first two copies; Google Drive never replaces them.

**Someone who controls the server may be able to delete the copy as well,** because the server has access to it. Whether
Google Drive can keep deleted files recoverable from such an attack is for the plan (OQ-605).

**Photos newer than the last copy can be lost,** up to a week's worth if backups are run weekly.

## 7. Boundary and non-goals

**Included:** copying the existing backup to Google Drive, its checks, retention and alerts, its setup and removal, and one
restore test from Google Drive alone.

**Excluded:** encrypting the copy; changing the external-drive backup or its manual start; backing up renditions, secrets
or the maintainer's own files; Google Photos; showing or sharing photos from Google Drive; a second cloud provider; and
importing existing photos (MIL-10).

## 8. Acceptance tests

| Test ID | Evidence required | Covers |
|---|---|---|
| AT-601 | After a backup with invented photos, Google Drive holds the dump and every original it lists, and no renditions; a second run uploads no original again | FR-601 |
| AT-602 | A copy cut off part-way fails, leaves no incomplete file that counts, and then finishes without repeating finished files; a file altered on the way is detected | FR-602, FR-603 |
| AT-603 | An original altered on the external drive does not replace the one in Google Drive; the copy fails and names the photo's ID | FR-604 |
| AT-604 | With more than 30 dumps and an expired deleted photo, only those past retention are removed; other files in the same account are untouched. With a failed backup, or a missing or empty folder, nothing is removed | FR-605, FR-606 |
| AT-605 | A failed copy and a missed week each alert separately from the external drive's alert; the backup on the external drive stays valid, and a release continues | FR-607, FR-608 |
| AT-606 | Low free space, simulated, produces an alert | FR-609 |
| AT-607 | The folder is not shared; 2-Step Verification is on; the maintainer confirms that nobody else can sign in, and a way to sign in without anything from the house; the server's access cannot list another file of the account; after it is withdrawn, a copy fails and alerts | NFR-601 to NFR-604 |
| AT-608 | **Restore test:** following the runbook, with neither the server's data nor the external drive, the database and all originals are restored from Google Drive into a separate place; every checksum matches, and the renditions are made again. Invented photos only. The maintainer confirms that the family was told | FR-610, FR-611, NFR-610 |
| AT-609 | The repository, CI logs and copy logs hold no account, folder address, secret or file name of a person; the Google Drive folder holds no secret of the server | NFR-605, NFR-606 |
| AT-610 | While a large copy runs, readiness stays healthy, and a photo can be opened and uploaded from mobile data; the connection to Google is encrypted | NFR-607, NFR-608 |
| AT-611 | The automated tests pass without a Google account or access to production | NFR-609 |

## 9. Open questions

| ID | Question | Owner |
|---|---|---|
| OQ-601 | **Resolved 2026-12-17:** the account is used only if nobody but the maintainer can sign in; sharing the storage plan is fine (NFR-602). The maintainer confirms it in AT-607. Original question: can anyone else sign in to the Google account with the 5 TB? | Maintainer |
| OQ-602 | **Resolved 2026-12-17: no.** The release needs the backup on the external drive; the copy to Google Drive alerts by itself (FR-608). Original question: does a failed copy to Google Drive stop a release? | Maintainer |
| OQ-603 | **Resolved 2026-12-17: yes,** the maintainer tells them before they upload real photos (NFR-610). Original question: are the family told that their photos are also stored with Google, not encrypted by Family Memories? | Maintainer |
| OQ-604 | How fast is the home's upload connection? It decides how long a copy takes and how much of the connection it may use (NFR-607). | Maintainer, for the plan |
| OQ-605 | **Resolved 2026-12-17 (plan DEC-601, DEC-602, DEC-605, DEC-607):** rclone, limited to the files it created; removed files stay in the trash for 30 days, and the external drive is unplugged between backups. Original question: which tool makes the copy, how does it get limited access that does not expire unnoticed, and how long do files deleted by mistake or by an attacker stay recoverable? | Plan |

## 10. Dependencies

- The backup scripts of SPEC-005 on the server (done: commit `e0a8af5`).
- The maintainer's Google account, with the paid storage plan kept active.
- OQ-601 to OQ-603 answered, and this specification approved (done).

## 11. References

- Google storage, limits and cancelled plans: <https://support.google.com/googleone/answer/9312312>,
  <https://support.google.com/googleone/answer/9056360>
- Daily upload limit (Google Workspace): <https://support.google.com/a/answer/172541>
- Limited access for an application: <https://support.google.com/cloud/answer/13807380>

## 12. Change control

Approved on 2026-12-17. Approval authorizes the document changes of §2, `plan.md` and `tasks.md`, but no code and no change to the server or the
Google account yet. A change to a requirement needs a new version and the maintainer's approval.

| Date | Version | Change |
|---|---|---|
| 2026-12-17 | 0.1.0 | First draft, from the maintainer's decisions of 2026-12-17. |
| 2026-12-17 | 1.0.0 | **Approved.** OQ-601 to OQ-603 resolved as proposed, which extends FR-608, NFR-602, NFR-610, AT-605, AT-607 and AT-608. |
| 2026-12-17 | 1.0.0 | Administrative: OQ-605 marked resolved by the approved plan. No requirement or version change. |
