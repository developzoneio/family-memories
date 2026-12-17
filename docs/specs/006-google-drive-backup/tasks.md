# SPEC-006 — Implementation Tasks

> **Source:** [plan.md](plan.md) v1.0.2 and [spec.md](spec.md) v1.0.0  
> **Status:** **Approved** — 2026-12-17, project maintainer (stated in session, tracking issue #125); Gate C exit; v1.0.1 approved 2026-12-17 (issue #121)  
> **Version:** 1.0.1  
> **Last updated:** 2026-12-17

## 1. How to use this document

This file defines the tasks; their status is the checklist of each slice issue. The rules of
[SPEC-001 tasks](../001-project-foundation/tasks.md) §1 apply (size, test first, change control), with these differences:

1. **IDs** are `T6-<slice><nn>`.
2. **Who** is **A** (the assistant, in this repository) unless **M** (the maintainer) is named.
3. **Test first:** every script task starts with a test that fails for the expected reason.
4. **Evidence** goes in the issue as a short result, without the Google account, folder addresses, file IDs or screenshots
   that show them (NFR-606).
5. **This workstation is also the live server** (plan §8). No task touches `C:\FamilyMemories`, the production containers, E:
   or the scheduled tasks, except T6-303, T6-401 and T6-402 where they say so, and those steps M runs. Scripts are tested on
   copies whose folders and Compose names are replaced, and whose pings, scheduler and Compose calls are stubs.
6. **Only M signs in to Google.** A never asks for or reads the access key, `rclone.conf` or recovery codes.
7. **No real family photo** is uploaded anywhere until AT-608 passes and the other conditions of NFR-610 are met.

## 2. Slice overview

| Slice | Tasks | Depends on | Pull requests |
|---|---|---|---|
| 1 — Proof with Google (#121) | T6-101 | — | None, or a plan change |
| 2 — Scripts (#122) | T6-201 … T6-206 | Slice 1 | T6-201; T6-202 … T6-204; T6-205 and T6-206 |
| 3 — Server (#123) | T6-301 … T6-303 | Slice 2 | T6-301; fixes from T6-302 |
| Acceptance (#124) | T6-401 … T6-403 | Slice 3 | T6-403 |

Merging the scripts changes nothing on the server: they reach it only when M repeats runbook Step 3 in T6-303.

## 3. Slice 1 — Proof with Google

### T6-101 — Try the Google access

- **Who:** A writes the commands, M runs them (about an hour)
- **Do:** M turns on 2-Step Verification, makes the Google client (plan §6), and downloads rclone 1.76.1 into a
  temporary folder, where its checksum is compared. With invented files and a **test folder** in Google Drive, show that:
  1. the client works in Personal mode without a verification by Google (R-603);
  2. rclone can create the folder, upload, list with SHA-256, move to the trash and report the free space;
  3. it cannot see a file that M uploaded through the website;
  4. an upload stopped half-way leaves no file, and the next run completes it;
  5. `--immutable` refuses a changed file, and names it;
  6. a separate read-only sign-in can download the folder (plan §7).
- **Done when:** all six are recorded. If one fails, **stop:** the plan is changed and approved before Slice 2.
- **After it:** M deletes the test files, but keeps the test access. Eight or more days later, M checks that it still works
  (DEC-602), and then deletes the test folder and the temporary settings file. The client is kept for T6-303. Slice 2 does
  not wait for this check, T6-303 does.
- **Traces:** FR-602 … FR-605, FR-609, NFR-604 · plan DEC-601, DEC-602, §8 T-1, R-603

## 4. Slice 2 — Scripts

### T6-201 — Script tests in the repository

- **Files:** `tests/home-server/` (new), `.github/workflows/ci.yml`, the root README
- **Do:** commit the 29 checks of `backup.ps1` and `release.ps1`, which exist only outside the repository today, as a script
  for Windows PowerShell 5.1 that works on copies (§1 rule 5). Add a CI job on Windows; an image is published only if it
  passes.
- **Done when:** the checks pass in CI and on this workstation against the unchanged scripts, and fail when a rule of the
  backup is broken on purpose. A check proves that no test can reach `C:\FamilyMemories`, E: or a scheduled task.
- **Traces:** NFR-609 · plan §8

### T6-202 — `last-backup.json`

- **Files:** `backup.ps1`, tests
- **Do:** write the file after a full success, through a temporary file (DEC-604).
- **Done when:** the tests show its content, with no name of a person; that it stays unchanged when the backup fails or
  reports a photo; and that the earlier 29 checks still pass.
- **Traces:** FR-601, FR-606 · plan §3, §5, DEC-604

### T6-203 — Copy and compare

- **Files:** `cloud-backup.ps1` (new), `common.ps1` if shared code is needed, tests
- **Do:** plan §4 steps 1 to 7, with a local folder in place of Google Drive. CI downloads rclone with its checksum.
- **Done when:** the tests show: photos from `originals` and `deleted` in one folder, then the dumps; a second run without
  uploads; continuing after an interruption; a file altered on the way, missing or without a checksum is found; an altered
  original does not replace the good one and is named by its ID; a missing marker, a newer dump than `last-backup.json`
  and a second copy at the same time stop it; a backup can run during a copy; secrets and other files are never copied;
  paths with spaces and Vietnamese letters work.
- **Traces:** FR-601 … FR-604, NFR-605, NFR-606, NFR-608 · plan §3, §4, DEC-601, DEC-603, DEC-608

### T6-204 — Expiry, free space and pings

- **Files:** `cloud-backup.ps1`, tests
- **Do:** plan §4 steps 8 to 10.
- **Done when:** the tests show: only dumps past the newest 30, and photos the drive no longer has, are removed; nothing is
  removed with a failed copy, with a new, empty, wrong or missing backup folder, or when a backup finished meanwhile;
  removal starts again after 30 backups on a new drive; foreign files stay; less than 100 GB fails with its message; each
  result sends the right ping.
- **Traces:** FR-605 … FR-607, FR-609 · plan §4, DEC-605, DEC-609, R-605

### T6-205 — Setup

- **Files:** `cloud-backup.ps1`, tests
- **Do:** `-Setup`: ask for the client and the `cloud` ping address, sign in with `drive.file`, make the folder and its marker,
  and store `secrets\rclone.conf` and `secrets\ping-cloud`, protected like the other secrets. Run again, it renews the
  sign-in and **keeps the same folder**.
- **Done when:** the tests cover it with a local folder, including a second run, a cancelled sign-in that leaves nothing
  half-made, and no secret in the output.
- **Traces:** FR-610, NFR-604 … NFR-606 · plan §3, §5, §6, R-602

### T6-206 — Start the copy

- **Files:** `backup.ps1`, `release.ps1`, tests
- **Do:** plan §5: start the copy after a backup and as the last step of a release; `-NoCloudCopy`.
- **Done when:** the tests show: a failed copy leaves the backup valid and says so; a release with a failed copy succeeds
  with a warning; a release that fails after its backup still starts the copy; without setup, both only warn.
- **Traces:** FR-601, FR-607, FR-608 · plan §5, DEC-606

## 5. Slice 3 — Server

### T6-301 — Runbook

- **Files:** the runbook, register
- **Do:** plan §6 and §7: Step 14; withdrawing access; unplugging and plugging in the drive, in Step 11 and Section 4; the
  `cloud` check in Step 5; the messages of the new script; the restore from Google Drive; C-11 and C-19 … C-22; replacing
  rclone (R-608).
- **Done when:** A has run every command that needs no Google account on copies, and M approves the text.
- **Traces:** FR-610, FR-611, NFR-601 … NFR-604 · plan §6, §7, DEC-607

### T6-302 — Independent review

- **Who:** a reviewer that did not write the scripts · **Depends on:** T6-206, T6-301
- **Do:** look for ways to lose or expose a copy: wrong removal, a bad copy accepted as good, secrets in output or in Google
  Drive, and a problem with Google that harms the backup on the drive or a release.
- **Done when:** every serious finding is fixed with a test, and the rest are recorded with M's decision.
- **Traces:** FR-602, FR-604 … FR-606, FR-608, NFR-604 … NFR-606

### T6-303 — Set up the server

- **Who:** M, A diagnoses · **Depends on:** T6-302, and the later check of T6-101
- **Do:** follow the runbook: repeat Step 3, measure the upload speed and set the limit (OQ-604), do Step 14, upload a few
  invented photos from a phone, run the backup, and unplug the drive. Then make one release.
- **Done when:** Google Drive holds the dump and the photos; a second backup uploads no photo again; `cloud` is green; the
  release is not held up.
- **Traces:** FR-601, FR-607, FR-608 · plan DEC-606 … DEC-609, AT-601

## 6. Acceptance

### T6-401 — Account, access and load

- **Who:** M, A prepares · **Depends on:** T6-303
- **Do:** AT-607: sharing, 2-Step Verification, who can sign in, a sign-in without anything from the house; withdraw the
  access, see the copy fail and alert, then give it again. AT-610: copy a large set of invented files to a **test folder**
  while a photo is opened and uploaded from mobile data.
- **Done when:** both pass; the test folder and files are deleted; a new copy to the real folder succeeds.
- **Traces:** NFR-601 … NFR-604, NFR-607, NFR-608 · AT-607, AT-610

### T6-402 — Restore test

- **Who:** M signs in and downloads, A runs the rest · **Depends on:** T6-303
- **Do:** following only the runbook, with the external drive **unplugged** and without reading the server's data, download
  the backup of invented photos with a second, read-only client and restore it in a separate Compose project with new secrets.
- **Done when:** every original matches the checksum in the restored database, the renditions return, old access is closed,
  and an invented photo opens in the browser. Deviations are corrected in the runbook. The project, the download and the
  second client are removed, and the server's next copy still works.
- **Traces:** FR-610, FR-611, NFR-610 · AT-608

### T6-403 — Verification report

- **Who:** A writes, M confirms · **Depends on:** T6-401, T6-402 · **Files:** `verification.md` (new), register, indexes, the
  SPEC-005 verification report (§6, AT-517)
- **Done when:** AT-601 … AT-611 each have a result with evidence. M confirms that the family was told (NFR-610). The report
  says which other conditions for real family photos are still open.
- **Traces:** AT-601 … AT-611, NFR-610

## 7. Traceability

| Acceptance test | Tasks that provide the evidence |
|---|---|
| AT-601 | T6-203, T6-303 |
| AT-602 | T6-101, T6-203 |
| AT-603 | T6-101, T6-203 |
| AT-604 | T6-204 |
| AT-605 | T6-204, T6-206, T6-303 |
| AT-606 | T6-204 |
| AT-607 | T6-101, T6-401 |
| AT-608 | T6-402, T6-403 |
| AT-609 | T6-203, T6-205, T6-302; every slice: secret scan in CI |
| AT-610 | T6-401 |
| AT-611 | T6-201 … T6-206 |

## 8. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-17 | 0.1.0 | First draft from plan v1.0.1: 13 tasks in three slices and acceptance. |
| 2026-12-17 | 1.0.0 | **Approved** by the project maintainer. T6-101: the test access is deleted after the later check, not before. Issues #121 … #125 created. |
| 2026-12-17 | 1.0.1 | Follows plan v1.0.2: Personal mode (T6-101), and a second client for the restore test (T6-402). **Approved** by the project maintainer. |
