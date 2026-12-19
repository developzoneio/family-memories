# SPEC-005 — Implementation Tasks

> **Milestone:** 4 — Photo upload and renditions  
> **Source:** [plan.md](plan.md) v1.5.0 and [spec.md](spec.md) v1.0.0<br>
> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-14 (stated in session, tracking issue #95); Gate C exit;
> v1.1.0, v1.2.0, v1.2.1 and v1.2.2 approved 2026-12-15 (stated in session, issue #99); v1.2.3 approved in session;
> **v1.3.0 and v1.3.1 approved 2026-12-16** (stated in session; issue #103);
> **v1.4.0 approved 2026-12-17** (stated in session; issue #116);
> **v1.5.0 approved 2026-12-19** (stated in session; issue #138)<br>
> **Version:** 1.5.0<br>
> **Last updated:** 2026-12-19

## 1. How to use this document

This file defines the tasks; their status is the checklist of each slice issue. The
rules of [SPEC-001 tasks](../001-project-foundation/tasks.md) §1 apply (size, test first, one pull request per slice,
change control), with these differences:

1. **IDs** are `T5-<slice><nn>`.
2. **Who** is **A** (the assistant, in this repository) unless **M** (the maintainer) is named.
3. **Test first:** every backend task starts with a test that fails for the expected reason.
4. **Evidence** goes in the issue as a short result. Test photos are made by the tests, apart from the HEIC photo of
   T5-101 (plan DEC-508). Names are invented.
5. **This workstation is also the live server** (plan §9, R-506). No task touches `C:\FamilyMemories`, the production
   containers, the backup drive E: or the scheduled tasks, except T5-403, which M runs. Scripts are tested on copies
   whose drive, folder and Compose names are replaced.
6. **No real family photo** is uploaded anywhere until a backup outside the house exists (NFR-506).
7. **Slice 1 uses three pull requests:** T5-101; T5-102 and T5-103; T5-104 and T5-105. Only the last one closes #99.
8. **Slice 2 uses two pull requests:** T5-201; T5-202 and T5-203. Only the second closes #100.
9. **The changes of plan v1.3.0 use two pull requests** within T5-501: the application and Compose file; then the backup,
   the release script and the runbook. **The changes of plan v1.3.1 use a third:** the backup scripts and the runbook.
   None of them closes #103.

## 2. Slice overview

| Slice | Tasks | Depends on |
|---|---|---|
| 1 — Storing photos (#99) | T5-101 … T5-105 | — |
| 2 — Renditions (#100) | T5-201 … T5-203 | Slice 1 |
| 3 — Pages (#101) | T5-301 … T5-305 | Slice 2 |
| 4 — Server and backup (#102) | T5-401 … T5-403 | Slice 3; T5-403 also needs the home server (#67, #68) |
| Acceptance (#103) | T5-501 … T5-502 | Slices 1 … 4 |
| Free-space reserve (#116) | T5-601 … T5-602 | Slice 4. Not part of acceptance, but required before any real family photo |
| Review findings (#138) | T5-701 … T5-702 | Acceptance and the free-space reserve (#116). Required before any real family photo |

**No release to the server** from the merge of T5-103 until #102 is merged (plan §8, R-508). The pull requests in between
say so.

## 3. Slice 1 — Storing photos

### T5-101 — HEIC in the production image

- **Who:** A
- **Files:** `tests/fixtures/photos/` (the HEIC photo and a note of how it was made), `scripts/verify-image.sh`, `Dockerfile`,
  Infrastructure (Magick.NET), Api (the `check-photo` command), `.gitattributes` (HEIC is binary), integration tests
- **Do:** generate a HEIC photo laid out as phones store one (plan DEC-508). Add Magick.NET (plan DEC-501) and the
  `check-photo` command (DEC-511). The image check runs it on the photo inside the production image, which writes a WebP.
- **Done when:** `scripts/verify-image.sh` passes and reports the photo upright with the expected size; the photo holds
  no location (checked by a test). If it cannot be decoded, stop: the plan changes to Ubuntu's `libheif` first (R-502).
- **Traces:** FR-506, NFR-505 · plan DEC-501, DEC-508, DEC-511, §9 T-1

### T5-102 — Formats, limits and paths

- **Files:** Domain and Application, unit tests
- **Do:** recognize JPEG, PNG and HEIC from their first bytes; the limits of DEC-509; the file paths of plan §4; the
  retry times of DEC-505.
- **Done when:** `scripts/verify.sh backend` passes with unit tests for each format and for files that only pretend to be
  one, the exact byte limit, and each path.
- **Traces:** FR-502, NFR-503 · plan §4, DEC-505, DEC-509

### T5-103 — Table and photo folder

- **Files:** Domain (the photo), Infrastructure, one migration, options, integration tests,
  `scripts/verify-image.sh` (a temporary photo folder), the root README (the local setting)
- **Do:** the `photos` table and its indexes (plan §3); the setting `Photos:Folder`, checked at startup; old leftovers in
  `incoming/` deleted at startup.
- **Done when:** the tests prove that a member with photos cannot be deleted, that the production database role can use
  the table but not change it, and that a missing or read-only folder stops the API with a clear message;
  `scripts/verify-image.sh` passes.
- **Traces:** FR-505, FR-513 · plan §3, §4

### T5-104 — Upload and list

- **Files:** Domain (the refusals), Api, Application, Infrastructure, integration tests
- **Do:** `POST /api/photos` and `GET /api/photos/mine` (plan §5): streaming to `incoming/`, the checksum, the checks
  and their Problem Details codes.
- **Done when:** JPEG, PNG and HEIC are stored byte for byte with the right checksum; a file over the limit gets 413, a
  renamed file 415, an unreadable image, or one over either size limit of DEC-509, 422; nothing is left in
  `incoming/` after a refusal; the list holds only the person's photos, newest first; a captured log holds no file name.
- **Traces:** FR-501 … FR-505, FR-510, NFR-503, NFR-504 · plan §5

### T5-105 — Serve, retry, delete, space

- **Files:** Domain, Api, Application, Infrastructure, integration tests
- **Do:** the rendition, retry, delete and storage routes of plan §5. Renditions are the only `/api` answers that may be
  cached.
- **Done when:** renditions are served with the headers of plan §5 and 404 while missing; a member gets 404 for someone
  else's retry or delete, the Admin can delete any photo; deleting removes the row and the files; storage reports used
  and free bytes to the Admin only; the existing test that lists every route finds the new ones closed without a session.
- **Traces:** FR-509, FR-511, FR-512, FR-514, FR-517 · plan §5

## 4. Slice 2 — Renditions

### T5-201 — Making the renditions

- **Files:** Application, Infrastructure, Api (`check-photo`), integration tests, plan and tasks
- **Do:** plan §6: read with the format given and the resource limits, shrink to 2048 px before turning upright
  and converting to sRGB, strip metadata, write WebP 82, and shrink the same pixels to 400 px for WebP 75. Stage
  both files in `incoming/` before replacing the files in `renditions/`. Use the same renderer in `check-photo`.
- **Done when:** `scripts/verify.sh backend` and `scripts/verify-image.sh` pass. Tests prove both long edges, no
  enlargement, all eight orientations, removal of invented GPS and camera data, colour conversion with a non-sRGB
  profile, CMYK, greyscale and transparency, the HEIC of T5-101, a 16,000 × 4,000 px panorama, and two rotated
  100-megapixel photos rendering together. A PNG claiming 100,000 × 100,000 px is refused without exhausting memory.
  Recoverable cut-off JPEG and HEIC files render, a cut-off PNG fails, and a retry replaces both WebPs.
- **Traces:** FR-506, FR-507, NFR-503 · plan §6, DEC-509

### T5-202 — Background worker

- **Files:** Api (hosted service), Infrastructure, integration tests
- **Do:** plan §6 and DEC-505: claiming 2 photos with a lease, the 3 tries, the failure code, waking after an upload,
  and re-queuing missing renditions at startup.
- **Done when:** with a controlled clock, a photo becomes `Ready`; an undecodable file is tried at 0, 1 and 10 minutes,
  then `Failed`; retry starts again; a lease that runs out is taken up again; two workers never process one photo;
  deleting rendition files and restarting makes them again; the original's checksum never changes.
- **Traces:** FR-505, FR-508, FR-509, FR-516 · plan §6, DEC-505

### T5-203 — Load

- **Files:** integration tests
- **Do:** upload twenty photos at once, and time a 48-megapixel, 25 MB photo.
- **Done when:** readiness stays healthy during the twenty uploads, and the large photo's renditions exist within one
  minute on this workstation; the time is recorded in the issue.
- **Traces:** NFR-502

## 5. Slice 3 — Pages

### T5-301 — Upload with progress

- **Files:** `src/frontend/src/api/` (the single HTTP module), photos feature
- **Do:** an upload function with progress, using `XMLHttpRequest` inside `http-client.ts` (plan §7), and the photos
  API functions.
- **Done when:** `scripts/verify.sh frontend` passes with tests for progress, success, each refusal code, a dropped
  connection, and the change header being sent.
- **Traces:** FR-502, FR-504 · plan §7

### T5-302 — Choosing and sending

- **Do:** add react-dropzone (FTC-19). The "Thêm ảnh" button and dropping on a computer; the accepted types of plan §7;
  the checks before sending; 2 at a time, each with progress and "Thử lại"; confirming before leaving while sending.
- **Done when:** component tests cover 21 photos, a file over the limit, a wrong type, a retry of one photo, and the
  accepted types listing HEIC.
- **Traces:** FR-501 … FR-504 · plan §7

### T5-303 — "Ảnh của tôi"

- **Do:** `/my-photos` and its menu entry; the tiles and their three states; asking every 3 seconds only while a photo
  is processing; the full-screen dialog (DEC-510); "Thử lại" and "Xóa" with confirmation.
- **Done when:** component tests cover each state, the polling starting and stopping, the dialog and deleting.
- **Traces:** FR-508 … FR-511 · plan §7, DEC-506, DEC-510

### T5-304 — Space on the Admin page

- **Do:** used and free space above the list of people (plan §7).
- **Done when:** component tests show it for the Admin, readable units, and an error that does not break the page.
- **Traces:** FR-517

### T5-305 — Browser tests

- **Do:** with a simulated API, the upload page at 360, 768 and 1280 px and by keyboard.
- **Done when:** `scripts/verify.sh` passes.
- **Traces:** NFR-507

## 6. Slice 4 — Server and backup

### T5-401 — Compose, scripts and runbook

- **Files:** `infra/home-server/compose.yml`, `release.ps1`, `backup.ps1`, the runbook
- **Do:** plan §8: the mounted photo folder and `FM_PHOTO_FOLDER`; the release creating the folder; the backup copying
  new originals, moving deleted ones and erasing old ones; the runbook's new step, Step 4, Section 5, C-16 … C-18.
- **Done when:** on a copy of `backup.ps1` with temporary folders (§1 rule 5): only new originals are copied, a deleted
  one moves to `deleted\<date>` and is erased after the oldest kept backup, a failed copy fails the backup and its ping;
  the maintainer approves the runbook change.
- **Traces:** FR-515, FR-516 · plan §8, DEC-502, DEC-503

### T5-402 — Rehearsal on this workstation

- **Who:** A prepares, M reviews the pages and uses the phones · **Depends on:** T5-401
- **Do:** run the production image under a separate Compose project with a temporary photo folder and invented photos,
  never the production containers. Upload from two browsers; back up to a temporary folder; restore into a separate
  database and folder, and watch the renditions return. Publish it for an hour through a temporary Cloudflare tunnel
  (plan §9): send a 25 MB photo at 2 Mbit/s, and choose photos from an iPhone and an Android phone. Check that the
  container can write to the mounted folder and reports its free space (R-504). Search the logs for file names.
- **Done when:** everything behaves as specified; the slow upload succeeds, or R-501 is raised to the maintainer; the
  search finds nothing; the maintainer accepts the pages and their Vietnamese text.
- **Traces:** FR-501 … FR-517, NFR-501, NFR-504, NFR-507

### T5-403 — Release to the server

- **Who:** M, A diagnoses · **Depends on:** T5-402, the home server (#67, #68), and a real iPhone photo that passed
  `check-photo` in the released image, upright and with the right colours (plan DEC-508)
- **Do:** follow the runbook: create the photo folder, release, upload a few invented photos from a phone, run the
  backup, then delete them.
- **Done when:** the photos appear on the phone, their originals are on the backup drive, and deleting them works. No
  real family photo is uploaded (NFR-506).
- **Traces:** FR-501, FR-511, FR-515, NFR-506

## 7. Acceptance

### T5-501 — Security review

- **Depends on:** T5-402
- **Do:** an independent review of the whole change by a reviewer that did not write it: hostile files, paths, who can
  fetch or delete what, and what reaches the logs.
- **Done when:** every serious finding is fixed, and the rest are recorded with a decision. The tests of plan §9 for
  v1.3.0 and v1.3.1 pass, and the maintainer approves the runbook changes.
- **Traces:** FR-509, FR-514 … FR-516, NFR-503, NFR-504 · plan §5, §6, §8, DEC-503, DEC-505

### T5-502 — Verification report

- **Who:** A writes, M confirms AT-517 · **Depends on:** T5-403, T5-501 · **Files:** `verification.md` (new), register,
  indexes
- **Done when:** AT-501 … AT-517 each have a result with evidence. AT-517 records the free space on both disks (OQ-510),
  and whether the backup outside the house exists (OQ-515). Until it does, and until uploads stop at a free-space reserve
  (plan R-511), the register says that Milestone 4 is complete but real photos must wait.
- **Traces:** AT-501 … AT-517, NFR-505, NFR-506, NFR-508

## 8. Free-space reserve

One pull request closes #116.

### T5-601 — The server stops uploads

- **Files:** Domain, Application, Infrastructure and Api (photos, errors and the storage route), unit and integration tests
- **Do:** plan §5 and DEC-512: the reserve, 507 with `photo_storage_full`, the `level` in the storage answer. The free
  space can be replaced in tests.
- **Done when:** the backend tests of plan §9 for v1.4.0 pass, each first seen failing for the expected reason.
- **Traces:** FR-502, FR-517, NFR-504 · plan §5, DEC-512, R-511

### T5-602 — The pages and the runbook

- **Files:** frontend (`api`, `features/photos`, the Vietnamese texts, tests), the runbook, register, README
- **Do:** plan §7. The runbook says what to do when the Admin page gives each message.
- **Done when:** the component and browser tests of plan §9 for v1.4.0 pass; the maintainer approves the Vietnamese texts
  and the runbook change.
- **Traces:** FR-502, FR-504, FR-517, NFR-507 · plan §7, DEC-512, R-511

## 9. Review findings

The findings of the independent review of issue #118, from plan v1.5.0. One pull request closes #138. The tests run on
copies and in their own Compose project, as in §1; none touches the production setup.

### T5-701 — The image limits

- **Files:** `PhotoMetadataCheck.cs` and its unit tests, `infra/home-server/compose.yml`, the repository check of the
  Compose file
- **Do:** plan §6: bound the HEIC colour properties together with the item locations. Plan §8: the `app` limit is
  4 GB, with its comment corrected.
- **Done when:** the image tests of plan §9 for v1.5.0 pass, each first seen failing for the expected reason; the peak
  of two damaged JPEGs rendering together in the production image is recorded in the pull request.
- **Traces:** NFR-503, AT-514 · plan §6, §8, R-505

### T5-702 — The backup and the runbook

- **Files:** `infra/home-server/backup.ps1`, `common.ps1` if needed, their tests, the runbook (Section 4, Section 5),
  register, README
- **Do:** plan §8: check a copy that is still needed before it is erased; stop a large deletion unless
  `-AllPhotosDeleted` is given; the runbook computes checksums directly and stops when it cannot; the restore renames a
  damaged original. Scripts stay ASCII only and run in Windows PowerShell 5.1.
- **Done when:** the backup tests of plan §9 for v1.5.0 pass in Windows PowerShell 5.1, each first seen failing with
  the scripts of `9626eea`; the earlier backup cases still pass; the maintainer approves the runbook change. The
  release to the server follows runbook Step 3, by the maintainer.
- **Traces:** FR-515, NFR-506 · plan §8, DEC-503, R-512

## 10. Traceability

| Acceptance test | Tasks that provide the evidence |
|---|---|
| AT-501 | T5-104, T5-402 |
| AT-502 | T5-102, T5-104, T5-302 |
| AT-503 | T5-302, T5-305 |
| AT-504 | T5-104, T5-202 |
| AT-505 | T5-101, T5-201 |
| AT-506 | T5-202, T5-303 |
| AT-507 | T5-104, T5-303 |
| AT-508 | T5-105, T5-303 |
| AT-509 | T5-103, T5-105 |
| AT-510 | T5-105 |
| AT-511 | T5-202, T5-401, T5-402 |
| AT-512 | T5-105, T5-304 |
| AT-513 | T5-203, T5-402 |
| AT-514 | T5-201 |
| AT-515 | T5-104, T5-402; every slice: secret scan in CI |
| AT-516 | T5-305, T5-402 |
| AT-517 | T5-502 |

## 11. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-14 | 0.1.0 | First draft from plan v1.0.0: 18 tasks in four slices and acceptance. |
| 2026-12-14 | 1.0.0 | **Approved** by the project maintainer. Issues #99 … #103 created. |
| 2026-12-15 | 1.1.0 | Follows plan v1.1.0: `check-photo` (T5-101), the image check's photo folder (T5-103), both size limits (T5-104, T5-201), caching (T5-105), three pull requests for Slice 1 (§1) and no release between Slice 1 and Slice 4 (§2). **Approved** by the project maintainer. |
| 2026-12-15 | 1.2.0 | Follows plan v1.2.0: T5-101 uses a generated HEIC photo, and T5-403 needs a real iPhone photo checked first. **Approved** by the project maintainer. |
| 2026-12-15 | 1.2.1 | Follows plan v1.2.1; the files of T5-103 include Domain. **Approved** by the project maintainer. |
| 2026-12-15 | 1.2.2 | Follows plan v1.2.2; the files of T5-104 and T5-105 include Domain, and those of T5-105 Infrastructure. **Approved** by the project maintainer. |
| 2026-12-15 | 1.2.3 | Follows plan v1.2.3 for rendering, damage handling, staging and `check-photo`; adds the corresponding tests and the pull request split for Slice 2. **Approved** by the project maintainer. |
| 2026-12-16 | 1.3.0 | Follows plan v1.3.0: the changes are made within T5-501, in two pull requests (§1); real photos also wait for the free-space reserve (T5-502). **Approved** by the project maintainer. |
| 2026-12-16 | 1.3.1 | Follows plan v1.3.1: a third pull request within T5-501 (§1), and its tests in the Done when of T5-501. **Approved** by the project maintainer. |
| 2026-12-17 | 1.4.0 | Follows plan v1.4.0: T5-601 and T5-602 for the free-space reserve (issue #116). **Approved** by the project maintainer. |
| 2026-12-19 | 1.5.0 | Follows plan v1.5.0: T5-701 and T5-702 for the findings of the independent review (issue #138). **Approved** by the project maintainer. |
