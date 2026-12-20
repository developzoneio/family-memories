# SPEC-005 — Implementation Verification Report

> **Specification:** [`spec.md`](./spec.md) — SPEC-005 v1.0.0, approved  
> **Version:** 1.0.3  
> **Status:** **Approved** by the project maintainer, 2026-12-17 (stated in session). AT-501 to AT-516 pass; AT-517 stays
> open until real use  
> **Verified:** 2026-12-17, on the released commit
> [`e0a8af5`](https://github.com/developzoneio/family-memories/commit/e0a8af5d35916df3c57e77c77c096b3b8353a1a9)  
> **Tasks:** T5-501, T5-502 (issue [#103](https://github.com/developzoneio/family-memories/issues/103))

This repository is public. All photos and names in the evidence are invented, apart from one iPhone photo that was
checked outside the repository. Times are +07:00.

## 1. Result

**AT-501 to AT-516 pass. AT-517 is open, so no real family photo may be uploaded yet** (NFR-506). What real photos wait
for is listed in Section 6.

| Check | Result |
|---|---|
| CI of the released commit | [Green run](https://github.com/developzoneio/family-memories/actions/runs/49964960424) at `e0a8af5`, including *Publish the image* |
| Backend tests (unit and integration) | 282 of 284 passed. 2 are skipped in CI, because only Windows refuses to delete a file that is in use |
| Frontend component tests | 109 of 109 passed |
| Browser tests | 70 passed, 5 skipped by design (tests that apply to one size class only) |
| Secret scan | No leaks found |
| Acceptance run on the released image | 32 of 32 checks passed (Section 2) |
| Release to the server | `922d0ad` on 2026-12-16 ([#102](https://github.com/developzoneio/family-memories/issues/102)); `e0a8af5` on 2026-12-17 by the maintainer, who reported all checks of the runbook green; `80ceef5` on 2026-12-20, with the changes of Section 6. The acceptance checks of Section 3 were not repeated on it |

## 2. How it was verified

| Name below | What it is |
|---|---|
| **Tests** | Automatic tests, which run in CI. Backend tests are under `tests/backend/`, frontend paths under `src/frontend/` |
| **Run** | The published image of `e0a8af5`, on 2026-12-17, with copies of its Compose file and scripts: a separate Compose project with PostgreSQL 18.7 and the limits of the server, temporary folders, no tunnel and replaced pings. Requests were sent directly to the API, not through the pages |
| **Script checks** | 29 checks of the backup scripts of `e0a8af5` in Windows PowerShell 5.1 ([#115](https://github.com/developzoneio/family-memories/pull/115)). CI does not run them |
| **Rehearsal** | T5-402, on 2026-12-15 with the code of [#112](https://github.com/developzoneio/family-memories/pull/112). The pages have not changed since |
| **Release** | T5-403, on the server on 2026-12-16 ([#102](https://github.com/developzoneio/family-memories/issues/102)) |

## 3. Acceptance evidence

| ID | Result | Tests | Other evidence |
|---|---|---|---|
| AT-501 | Pass | `Photos/UploadTests.cs`: `Upload_EachFormat_IsStoredByteForByte`, `Upload_ByTheAdmin_IsStored` (JPEG), `Upload_WithoutSession_IsRefused` | Run: a member and the Admin each stored a JPEG, a PNG and a HEIC photo; without access, 401. |
| AT-502 | Pass | `Photos/UploadTests.cs`: `Upload_OneByteOverTheLimit_IsRefused`, `Upload_ThatIsNoSupportedPhoto_IsRefused`; `features/photos/MyPhotosPage.test.tsx`: "refuses oversized and unsupported files including a renamed file", "accepts HEIC and HEIF in the native picker and refuses the entire selection of 21" | Run: one byte over the limit got 413; a renamed text file and a GIF got 415. |
| AT-503 | Pass | `features/photos/MyPhotosPage.test.tsx`: "sends only two at once and confirms each file", "retries the failed file without resending the successful file" | Run: twenty photos, two at a time, one cut off on the way. Nineteen were stored, and nothing was left of the other. Sent again alone, it was stored too; the checksums show each of the twenty exactly once. **The page itself was tested with up to three photos,** not twenty. |
| AT-504 | Pass | `Photos/UploadTests.cs`: `Upload_EachFormat_IsStoredByteForByte`; `Photos/PhotoWorkerTests.cs`: `Upload_BecomesReadyAndRestartRebuildsAMissingRendition` | Run: after a restore, all 47 originals still matched their checksums once their renditions had been made again. |
| AT-505 | Pass, see Section 7 item 1 | `Photos/PhotoRenditionTests.cs`: `Render_LimitsEachLongEdgeWithoutEnlarging`, `Render_MovesAllFourCornersToTheirUprightPositions` (all eight orientations), `Render_RemovesCameraLocationProfileAndComment`, `Render_RecoversTheHeicFixture` | Rehearsal: shown in Chrome and Edge. Release: 5 JPEG and 1 HEIC from a phone; a real iPhone HEIC passed `check-photo`, upright and with the right colours. |
| AT-506 | Pass | `Photos/PhotoWorkerTests.cs`: `UndecodablePhoto_RetriesAtZeroOneAndTenMinutesAndCanBeRetriedByItsUploader`, `InterruptedTries_AreCountedAndEndAsFailed`; `Photos/StoredPhotoTests.cs`: `Retry_FailedPhoto_StartsAgainWithAllItsTries`; `features/photos/MyPhotosPage.test.tsx`: "shows processing, ready and failed photos, and opens the large rendition", "loads a processing photo again and stops polling once the photo is ready", "confirms deletion, with cancel keeping the photo and confirm removing it" | Run: the renditions of every photo were made. |
| AT-507 | Pass | `Photos/MyPhotosTests.cs`: `List_HoldsOnlyTheOwnPhotos_NewestFirst`; `e2e/photos.spec.ts`: "uploads a photo by keyboard, confirms before leaving and opens the large rendition" | Run: the list held only that person's twenty photos, newest first. |
| AT-508 | Pass | `Photos/StoredPhotoTests.cs`: `Delete_OwnPhoto_RemovesTheRowAndTheFiles`, `Delete_PhotoOfSomeoneElse_IsNotFoundForAMemberButWorksForTheAdmin` | Run: one photo deleted by its owner and one by the Admin; no file was left and their addresses got 404. Release: 6 photos deleted, no file left. |
| AT-509 | Pass | `Photos/StoredPhotoTests.cs`: `Delete_ByAPersonWhoWasRevoked_IsRefusedAndThePhotoStaysTheirs` | Run: the same, with 401. |
| AT-510 | Pass | `Access/ClosedByDefaultTests.cs`: `Send_WithoutSession_IsRefusedByEveryRouteThatIsNotPublic` walks every route the app maps | Run: all six photo routes got 401 without access. |
| AT-511 | Pass | — | Run: the first backup copied all 47 originals and no rendition; the second copied only the one new original and archived the two deleted ones. Restoring the first backup into another database and folder brought back all 47 originals with the right checksums, and all 94 renditions were made again. Script checks: a drive that cannot be written fails the backup and its ping. |
| AT-512 | Pass | `Photos/StorageTests.cs`: `Get_Storage_ReportsUsedAndFreeBytesToTheAdminOnly`; `features/photos/MyPhotosPage.test.tsx`: "shows used and free capacity with readable units", "does not fetch or show storage for members" | Run: 200 for the Admin, 403 for a member. |
| AT-513 | Pass | `Photos/PhotoLoadTests.cs`: `Readiness_StaysHealthyWhileTwentyPhotosUploadAndRender`, `Renditions_ForA48Megapixel25MegabytePhotoAreReadyWithinOneMinute` (JPEG) | Rehearsal: 25 MB at 2 Mbit/s through a temporary public Cloudflare address took 107.7 seconds and succeeded (plan §9). Run: the renditions of a 25 MB HEIC, padded to that size, existed after 1.0 second; a 48-megapixel one took 1.86 seconds in [#110](https://github.com/developzoneio/family-memories/pull/110). Readiness was asked 56 times while photos were sent, twenty of them at once, and was always healthy. |
| AT-514 | Pass, see Section 5 | `Photos/PhotoRenditionTests.cs`: `Render_RefusesOversizedHeaders`; `Photos/UploadTests.cs`: `Upload_ThatCannotBeReadOrIsTooLargeInPixels_IsRefused`; `Photos/PhotoMetadataTests.cs` (bounded metadata) | Run: a PNG claiming 100,000 x 100,000 px and a damaged JPEG got 422. The application never restarted or ran out of its 3 GB of memory. |
| AT-515 | Pass | `Photos/UploadTests.cs`: `Upload_Always_LogsNoFileName`; `Photos/FailedSaveTests.cs`; gitleaks in the CI job *Repository checks* | Run and rehearsal: the logs held none of the file names. Test photos are generated (`tests/fixtures/photos/README.md`). |
| AT-516 | Pass | `e2e/photos.spec.ts` at 360, 768 and 1280 px, by keyboard | Rehearsal: the maintainer chose photos on an iPhone and an Android phone, and approved the Vietnamese text on 2026-12-15. |
| AT-517 | **Open** | — | The backup outside the house does not exist yet (OQ-515). Free space on the disks: Section 6. |

## 4. Security review (T5-501)

Independent reviewers, who did not write the change, reviewed it and then tested the fixes of plan v1.3.0 at `581b934`.
Their full result is in
[#103](https://github.com/developzoneio/family-memories/issues/103#issuecomment-7767746093).

| ID | Severity | Finding | Decision |
|---|---|---|---|
| F1 | High | An interrupted rendition was tried without end, and image metadata could use too much memory | **Fixed** ([#113](https://github.com/developzoneio/family-memories/pull/113)). The reviewers confirmed the first part. The second was measured by its author only (Section 5) |
| F2 | Medium | A database interruption stopped the application | **Fixed** (#113), confirmed: it recovered after 42 seconds without a database |
| F3 | Medium | The backup treated a lost original as deleted | **Fixed** ([#114](https://github.com/developzoneio/family-memories/pull/114)), confirmed over 35 backups |
| F4 | Low | Decoding has no time limit | **Accepted** by the maintainer (plan R-509) |
| F5 | — | Uploads continue until the disk is full | **Fixed** in [#116](https://github.com/developzoneio/family-memories/issues/116) ([#137](https://github.com/developzoneio/family-memories/pull/137), plan R-511), released on 2026-12-20 |
| B1, B2 | Medium | The backup could blame a good original for a damaged copy, or offer a damaged copy for restoring | **Fixed** ([#115](https://github.com/developzoneio/family-memories/pull/115)) |
| B3 … B7 | Low | Empty database, wrong clock, unreadable original, Vietnamese letters in the folder name, leftovers | **Fixed** (#115) |
| I1, I3, I4 | Info | An over-long form boundary gave 500; the backup compared no checksums; no extra limits for the `app` container | **Fixed** (#113, #114), confirmed |
| I2 | Info | Renditions stay in the browser's cache after signing out | **Accepted** by the maintainer (plan R-510) |

B1 to B7 were found by the reviewers. Their fixes were tested by their author with the script checks, of which 11 failed
with the earlier scripts, at least one for each problem. **The reviewers have not checked these fixes.**

## 5. Decisions of the maintainer

Decided on 2026-12-17 (stated in session).

| # | Question | Decision |
|---|---|---|
| 1 | May T5-501 close without an independent check of malformed image files (F1, second part)? | **Yes.** The check stays required before any real family photo (Section 6) |
| 2 | May T5-501 close without an independent check of the fixes of B1 to B7? | **Yes.** No real photo depends on the backup yet. This check too is required before any real family photo (Section 6) |
| 3 | Accept three Info findings: a mistyped `-Destination` is created without a warning; an animated PNG of about 500 frames or more is refused; after an interrupted first try, the third can come after 9 minutes instead of 10 | **Accepted:** no photo is lost |

## 6. Before any real family photo

| Required | State |
|---|---|
| A backup outside the house, restored once as a test (NFR-506, OQ-515) | **Open:** [SPEC-006](../006-google-drive-backup/spec.md): the copy to Google Drive is built ([#122](https://github.com/developzoneio/family-memories/issues/122)) and its runbook is approved (v1.8.0, v1.8.1). Left: the test of the Google access ([#121](https://github.com/developzoneio/family-memories/issues/121)), the setup on the server ([#123](https://github.com/developzoneio/family-memories/issues/123), T6-303) and the restore test ([#124](https://github.com/developzoneio/family-memories/issues/124)) |
| Free space for three years of photos, about 120–180 GB, on both disks (NFR-508, OQ-510) | **Done** 2026-12-20: 581 GiB free on the photo disk and 207 GiB on the backup drive, enough on both. The backup drive also holds other files of the maintainer, so its free space is checked again with C-18 of the runbook |
| Uploads stop before the disk is full (plan R-511) | **Done:** released to the server as [`80ceef5`](https://github.com/developzoneio/family-memories/commit/80ceef52b354912e73334fd97601a18f0b18d05f) on 2026-12-20 by the maintainer ([#116](https://github.com/developzoneio/family-memories/issues/116), code in [#137](https://github.com/developzoneio/family-memories/pull/137)). An upload from a phone was stored and its renditions were made. The refusal below the reserve was tested automatically only, not on the server |
| An independent check of malformed image files, with memory and time, in the production image with its limits | **Done** 2026-12-19 in [#118](https://github.com/developzoneio/family-memories/issues/118#issuecomment-7867645680): every file was refused or failed alone, and the application never stopped. Its findings are in the next row |
| An independent check of the backup fixes B1 to B7 | **Done** 2026-12-19 in [#118](https://github.com/developzoneio/family-memories/issues/118#issuecomment-7867645680): B1 to B7 hold. Its findings are in the next row |
| The findings of those checks are fixed and released: F1, R1 and F2 are required; F3, F4 and R2 are fixed with them | **Done:** released to the server as [`80ceef5`](https://github.com/developzoneio/family-memories/commit/80ceef52b354912e73334fd97601a18f0b18d05f) on 2026-12-20 by the maintainer ([#138](https://github.com/developzoneio/family-memories/issues/138); plan v1.5.0 in [#139](https://github.com/developzoneio/family-memories/pull/139), the fix in [#140](https://github.com/developzoneio/family-memories/pull/140)). Checked on the server: the `app` limit is 4 GB, the scripts and the Compose file are those of this commit, and the backup before the release succeeded |

## 7. Observations

None of these blocks acceptance.

1. **No list of supported browsers exists** (Product Requirements OQ-P14 is open). AT-505 was therefore judged by the
   browsers that were used: Chrome, Edge, and the browsers of an iPhone and an Android phone. Firefox, and Safari on a
   Mac, were not tried.
2. **Not tested:** a full or unplugged drive, a power loss, and backups with thousands of photos or many full-size ones.
3. **The releases came before SPEC-003 was accepted,** by the maintainer's decision (#102). Its checks that these
   versions affect are repeated in [#68](https://github.com/developzoneio/family-memories/issues/68).

## 8. Requirement coverage

| Requirement | Evidence |
|---|---|
| FR-501 | AT-501 |
| FR-502, FR-503 | AT-502 |
| FR-504 | AT-503 |
| FR-505 | AT-504 |
| FR-506, FR-507 | AT-505 |
| FR-508, FR-509 | AT-506 |
| FR-510 | AT-507 |
| FR-511, FR-512 | AT-508 |
| FR-513 | AT-509 |
| FR-514 | AT-510 |
| FR-515, FR-516 | AT-504, AT-511 |
| FR-517 | AT-512 |
| NFR-501, NFR-502 | AT-513 |
| NFR-503 | AT-502, AT-514, Section 4 |
| NFR-504, NFR-505 | AT-515 |
| NFR-506, NFR-508 | AT-517, open (Section 6) |
| NFR-507 | AT-516 |

## 9. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-17 | 0.1.0 | Draft: AT-501 to AT-516 pass on the released version (issue #103). |
| 2026-12-17 | 1.0.0 | **Approved** by the project maintainer, with the decisions of Section 5. AT-517 stays open. |
| 2026-12-17 | 1.0.1 | Section 6 names SPEC-006, approved the same day: the backup outside the house goes to Google Drive and is not encrypted by Family Memories. No result changes. |
| 2026-12-19 | 1.0.2 | Section 6: both independent checks are done (#118), and fixing and releasing their findings (#138) is required before any real family photo. The rows of SPEC-006 and of the free-space reserve (#116) show where they stand. No result changes. |
| 2026-12-20 | 1.0.3 | Section 6: the free-space reserve (#116) and the fixes of the independent checks (#138) are released as `80ceef5`, and both disks have enough free space. Only the backup outside the house (SPEC-006) is left. Sections 1 and 4 (F5) follow. No result changes. |
