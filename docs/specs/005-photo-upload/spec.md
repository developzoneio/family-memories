# SPEC-005 — Photo Upload and Renditions

> **Project:** Family Memories  
> **Milestone:** 4 — Photo upload and renditions  
> **Status:** **Approved** — 2026-12-14, project maintainer (stated in session; issue #94); v1.1.0 approved with SPEC-006, 2026-12-17; v1.2.0 approved 2026-12-24 (issue #149)  
> **Version:** 1.2.0  
> **Created:** 2026-12-14  
> **Specification owner:** Project maintainer  
> **Decision basis:** maintainer decisions in session, 2026-12-14 (§2)

## 1. Intent

Let family members put their photos into Family Memories from a phone or a computer. **Each photo is kept exactly as it
was taken, and also in smaller copies that every browser can show,** including iPhone photos (HEIC).

This milestone stores photos and shows each person their own uploads. Sharing them with the family on a timeline is
Milestone 5.

This specification defines observable outcomes. Technology and design details belong in `plan.md`.

## 2. Context

Decided by the maintainer on 2026-12-14:

- Photos are stored **on the home server's disk, outside the database**. The manual backup to the external drive also
  copies the originals; the smaller copies are not backed up, because they are made again from the originals.
- **Every member and the Admin can upload.** A person deletes their own photos; the Admin can delete any photo.
  Deleting is permanent.
- **Up to 20 photos** per selection, each sent and stored on its own, with its own progress and retry.
- **Three renditions,** a small one (long edge about 400 px) for grids, a middle one (long edge about 1280 px) for photos
  as wide as a phone (v1.2.0), and a large one (long edge about 2048 px) for full screen, in WebP, turned upright,
  without location or camera data. The original is not changed.
- **A revoked member's photos stay,** shown under their name. They can no longer delete them; the Admin can.
- A photo shows **"Đang xử lý"** until its renditions exist. The server retries by itself; after that the photo shows
  **"Không xử lý được ảnh này"**, and the uploader can try again or delete it.
- This milestone includes a minimal **"Ảnh của tôi"** page with the person's own uploads.
- **Real family photos wait for a backup outside the house** (SPEC-003 NFR-307), which is specified separately. Until
  then, the milestone is built and tested with invented photos. The external drive stays unencrypted at home (§6).
- **No storage limit** per person. The Admin page shows the space used by photos and the free space on the disk.

This changes earlier decisions, which are updated when this specification is approved:

| Earlier decision | Becomes |
|---|---|
| Photos in Azure Blob Storage, uploaded by the browser directly to it (Backend Design MED-01, MED-02; Technical Design CTX-05; Product Requirements QLT-06) | Photos on the home server's disk, outside the database. Each photo is sent to the site in its own request, which fits Cloudflare's 100 MB request limit and the application's own limit |
| The manual backup copies the database (SPEC-003 FR-314) | The same backup also copies new originals to the external drive |
| Encryption of the backup drive decided again before Milestone 4 (SPEC-003 plan OQ-307, runbook Step 4) | The drive stays unencrypted at home, and the maintainer accepts the risk (§6). The backup outside the house is not encrypted either (SPEC-006, 2026-12-17) |
| Rules for the Azure region that holds the photos (Product Requirements PRV-04) | The photos stay on the home server and its drive; the copy outside the house is decided in its own specification |

Unchanged: JPEG, PNG and HEIC up to 25 MB (CAP-01), originals kept unchanged (CAP-02), photos only (CAP-10), content
visible to the family only (PRV-01, PRV-05), a removed person's content stays (FAM-07), and a backup outside the house
before real photos (SPEC-003 NFR-307).

**Path to the server, checked 2026-12-14.** Cloudflare's Free plan accepts at most 100 MB per request, and waits at most
125 seconds for the server to answer; neither can be changed. Whether a slow upload counts against those 125 seconds
is not documented (OQ-512). Without a setting, the application accepts about 30 MB per request. One photo per request
stays under every limit; several photos in one request would not.

Milestone 2 is not finished (#67, #68). This specification can be built and tested on the development computer; only
its release needs the server.

## 3. User stories (prioritized)

### US-501 — Upload photos (P1)

As a family member, I want to choose photos on my phone or computer and send them, so they are kept safely.

1. **Given** up to 20 JPEG, PNG or HEIC photos of up to 25 MB each, **when** I send them, **then** I see the progress of
   each photo, and each is confirmed when it is stored.
2. **Given** a file that is not a JPEG, PNG or HEIC photo, or is larger than 25 MB, **when** I choose it, **then** it is
   refused before it is sent, with a message saying why.
3. **Given** one photo failed to send, for example because the connection dropped, **when** I try again, **then** only that
   photo is sent again, and the others stay stored.

### US-502 — See my photos (P1)

As a family member, I want to see the photos I uploaded, including those from an iPhone.

1. **Given** photos I uploaded, **when** I open "Ảnh của tôi", **then** I see them, newest first, and can open each one
   at full screen.
2. **Given** a photo just uploaded, **when** its copies are not ready yet, **then** it shows "Đang xử lý", and then the
   photo without my having to reload.
3. **Given** a HEIC photo, **when** I open it on any supported browser, **then** it is shown the right way up.

### US-503 — A photo that cannot be processed (P2)

As a family member, I want to know when something went wrong with a photo, and what I can do.

1. **Given** the server could not make the copies of a photo, even after retrying, **when** I look at it, **then** it shows
   "Không xử lý được ảnh này", and I can try again or delete it.

### US-504 — Delete a photo (P1)

As a family member, I want to delete a photo I uploaded by mistake.

1. **Given** a photo of mine, **when** I delete it and confirm, **then** it is gone from the server, and nobody can open it.
2. **Given** a person whose access was revoked, **when** anyone looks at their photos later, **then** the photos are still
   there under their name.

### US-505 — Keep the photos safe (P1)

As the maintainer, I want the photos to be in the backup I already run, and to come back after a restore.

1. **Given** new photos since the last backup, **when** I run the backup, **then** their originals are copied to the
   external drive, and photos copied before are not copied again.
2. **Given** a backup, **when** I restore it, **then** every photo in the database has its original, and the copies are
   made again.

### US-506 — Watch the space (P3)

As the Admin, I want to see how much space the photos use, so I know when the disk will be full.

1. **Given** the Admin page, **when** I open it, **then** I see the space used by photos and the free space on the disk.

## 4. Functional requirements

| ID | Requirement | Story |
|---|---|---|
| FR-501 | Every person with access, members and the Admin, MUST be able to upload photos. Without access, an upload MUST be refused. | US-501 |
| FR-502 | Only JPEG, PNG and HEIC photos of up to 25 MB MUST be accepted, judged by the file's content and not its name. Others MUST be refused before they are sent where the browser can tell, and always by the server, with a message saying why. | US-501 |
| FR-503 | A person MUST be able to send up to 20 photos at once. A larger selection MUST be refused with a message giving the limit. | US-501 |
| FR-504 | Each photo MUST be sent and stored on its own, with its own progress and confirmation. A failed photo MUST NOT affect the others, and MUST be retryable alone. | US-501 |
| FR-505 | The original MUST be stored exactly as uploaded, byte for byte, and never changed afterwards. | US-501, US-505 |
| FR-506 | For each photo, the server MUST make a small rendition (long edge about 400 px), a middle rendition (long edge about 1280 px) and a large rendition (long edge about 2048 px), never larger than the original, turned upright, that every supported browser can display, including for HEIC. | US-502 |
| FR-507 | Renditions MUST NOT contain location or camera data. | US-502 |
| FR-508 | Storing a photo MUST NOT wait for its renditions. Until they exist, the photo MUST show "Đang xử lý", and MUST then show the photo without a reload. | US-502 |
| FR-509 | When renditions cannot be made, the server MUST retry by itself. After the last try, the photo MUST show "Không xử lý được ảnh này", and the uploader MUST be able to try again or delete it. The original MUST be kept. | US-503 |
| FR-510 | A page "Ảnh của tôi" MUST list the person's own photos, newest first, with the small rendition or the photo's state, and open the large rendition at full screen. | US-502 |
| FR-511 | A person MUST be able to delete their own photo after confirming. Deleting MUST remove the original and the renditions from the server, and the photo MUST no longer be served. | US-504 |
| FR-512 | The Admin MUST be able to delete any photo. In this milestone the Admin sees only their own photos (§7). | US-504 |
| FR-513 | A revoked person's photos MUST stay, attributed to them. The revoked person MUST NOT be able to delete them. | US-504 |
| FR-514 | Photos and renditions MUST be served only to people with access. Without access, every photo address MUST be refused. | US-502 |
| FR-515 | The manual backup MUST also copy to the external drive the originals it has not copied before. Renditions MUST NOT be copied. A failed copy MUST make the backup fail, as a failed database backup does. | US-505 |
| FR-516 | The restore procedure MUST bring back the database and the originals together, and make the renditions again. After a restore, every photo in the database MUST have its original. | US-505 |
| FR-517 | The Admin page MUST show the space used by photos and the free space on the disk that holds them. There MUST be no limit per person. | US-506 |

## 5. Nonfunctional and security requirements

| ID | Requirement |
|---|---|
| NFR-501 | **Uploads pass the path to the server:** a 25 MB photo uploads through the public address from a phone whose upload speed is at least 2 Mbit/s. |
| NFR-502 | **Renditions are quick:** for a 25 MB HEIC photo they exist within one minute on the server when nothing else is uploading. Twenty photos uploading at once do not stop other people from using the site, and readiness stays healthy. |
| NFR-503 | **A file is not trusted:** a renamed file is refused; a damaged or hostile image, such as one that claims enormous dimensions, cannot stop the application or affect other photos. |
| NFR-504 | **Logs hold photo IDs only:** no file names, image data or location. |
| NFR-505 | **No real family photos** in Git, tests, CI logs, issues or screenshots. Test photos are made by the tests or carry a licence that allows it. |
| NFR-506 | **No real family photos on the server** until a backup outside the house exists (SPEC-003 NFR-307): the one in Google Drive, restored once as a test ([SPEC-006](../006-google-drive-backup/spec.md) AT-608). |
| NFR-507 | The pages are in Vietnamese, and usable by keyboard and at 360, 768 and 1280 px, with text an older relative can follow. Choosing photos works from the photo library of an iPhone and of an Android phone. |
| NFR-508 | **Room to grow:** at about 40–60 GB of originals a year (QLT-01a), the server disk and the external drive hold at least three years of photos (OQ-510). |

## 6. Accepted risk

**The external drive is not encrypted.** Anyone who has it can see the family's original photos. The maintainer accepts
this while the drive stays at home.

**The backup outside the house is not encrypted by Family Memories.** Its risk is accepted in
[SPEC-006](../006-google-drive-backup/spec.md) §6, and real photos wait for it (NFR-506).

**Originals keep their location data,** because they are kept unchanged (CAP-02). In this milestone only the uploader
sees their own photos; the question returns with downloading originals (Milestone 7).

**Cloudflare sees the photos in transit,** because it ends the HTTPS connection (ADR-003).

**Deleting is permanent and cannot be undone.** A deleted photo may stay on the external drive (OQ-511).

## 7. Boundary and non-goals

**Included:** choosing and uploading photos, storing originals, renditions and their states, the page "Ảnh của tôi",
deleting one's own photo, the Admin's space display, and the photos in the manual backup and the restore.

**Excluded:** showing photos to the rest of the family, posts, captions, the timeline, comments and reactions (Milestone 5);
albums (Milestone 6); downloading originals (Milestone 7); importing existing photos (MIL-10). Also excluded: video, a
recycle bin, editing or rotating photos by hand, detecting duplicates, reading the capture date or location (OUT-06),
camera-roll sync, a storage limit, and the backup outside the house, which has its own specification.

**The Admin deleting other people's photos** is required (FR-512), but has no page until Milestone 5, the first place
those photos are seen.

## 8. Acceptance tests

| Test ID | Evidence required | Covers |
|---|---|---|
| AT-501 | A member and the Admin each upload JPEG, PNG and HEIC photos; without access, an upload is refused, checked automatically | FR-501 |
| AT-502 | A file over 25 MB, a renamed non-image and an unsupported format are refused by the page and by the server, with a message; 21 photos are refused with the limit | FR-502, FR-503, NFR-503 |
| AT-503 | Twenty photos are sent; one is interrupted, retried alone and stored; the others are stored once each | FR-504 |
| AT-504 | The stored original has the same checksum as the uploaded file, also after its renditions are made again | FR-505, FR-516 |
| AT-505 | All three renditions have the required long edge, are never larger than the original, are upright for each orientation, contain no location or camera data, and display in the supported browsers, including from HEIC | FR-506, FR-507 |
| AT-506 | A photo shows "Đang xử lý" and then the photo without a reload; a photo that cannot be processed is retried, then shows the failure, and "try again" and "delete" both work | FR-508, FR-509 |
| AT-507 | "Ảnh của tôi" lists only the person's own photos, newest first, and opens the large rendition | FR-510 |
| AT-508 | Deleting removes the original and renditions from the server, and their addresses are refused; the Admin can delete a member's photo through the API | FR-511, FR-512 |
| AT-509 | After revoking a person, their photos stay attributed to them, and they can no longer delete them | FR-513 |
| AT-510 | Every photo address is refused without access, checked automatically for each route | FR-514 |
| AT-511 | A backup copies only new originals and no renditions; a failed copy fails the backup; a restore into a separate place has every original, and the renditions are made again. Run on the development computer | FR-515, FR-516 |
| AT-512 | The Admin page shows the space used and free; a member cannot see it | FR-517 |
| AT-513 | A 25 MB photo uploads through the public address with the upload speed limited to 2 Mbit/s; renditions of a 25 MB HEIC exist within one minute, and readiness stays healthy during twenty uploads | NFR-501, NFR-502 |
| AT-514 | A hostile image (enormous dimensions, damaged file) is refused or fails alone, and the application keeps running | NFR-503 |
| AT-515 | Logs of a full run hold no file name or image data; the secret scan passes, and tests use generated or licensed photos | NFR-504, NFR-505 |
| AT-516 | Browser tests pass at 360, 768 and 1280 px, including by keyboard; the maintainer chooses photos from an iPhone and an Android phone and reviews the Vietnamese text | NFR-507 |
| AT-517 | Before real use, the maintainer confirms the backup outside the house exists and was restored once (SPEC-006 AT-608), and the free space on both disks covers three years | NFR-506, NFR-508 |

## 9. Open questions

| ID | Question | Owner |
|---|---|---|
| OQ-501 | **Resolved 2026-12-14:** on the server's disk, outside the database; new originals copied to the external drive by the manual backup; renditions not backed up. Original question: where are originals and renditions stored, and how are they backed up? | Maintainer |
| OQ-502 | **Resolved 2026-12-14:** every member and the Admin upload; a person deletes their own photos, the Admin any photo; deleting is permanent. Answers SPEC-004 OQ-404. Original question: who can upload and delete? | Maintainer |
| OQ-503 | **Resolved 2026-12-14:** up to 20 per selection, each sent on its own (Product Requirements OQ-P12). Original question: how many photos per upload? | Maintainer |
| OQ-504 | **Resolved 2026-12-14:** two renditions, about 400 px and 2048 px, WebP, upright, without location or camera data (OQ-P12, Backend Design OQ-B03). A middle one of about 1280 px was added in v1.2.0. Original question: which sizes and format? | Maintainer |
| OQ-505 | **Resolved 2026-12-14:** a revoked member's photos stay under their name; only the Admin can delete them (FAM-07). | Maintainer |
| OQ-506 | **Resolved 2026-12-14:** "Đang xử lý", retries by the server, then "Không xử lý được ảnh này" with try again or delete. Original question: what does the person see while processing, or when it fails? | Maintainer |
| OQ-507 | **Resolved 2026-12-14:** a minimal page "Ảnh của tôi" in this milestone. Original question: does viewing wait for Milestone 5? | Maintainer |
| OQ-508 | **Resolved 2026-12-14:** real photos wait for an encrypted backup outside the house, specified separately; the external drive stays unencrypted at home. **Changed 2026-12-17:** that backup is not encrypted by Family Memories (SPEC-006). Original question: how are SPEC-003 NFR-307 and the drive's encryption handled? | Maintainer |
| OQ-509 | **Resolved 2026-12-14:** no limit per person; the Admin sees space used and free (Frontend Design OQ-F07). | Maintainer |
| OQ-510 | How much free space do the server disk and the external drive have for photos (NFR-508)? | Maintainer, before real use (AT-517) |
| OQ-511 | **Resolved 2026-12-14 (plan DEC-503):** a deleted original stays on the drive until it is older than the oldest kept database backup. Original question: should the backup also remove deleted photos from the drive, and after how long? | Maintainer, in the plan |
| OQ-512 | **Resolved 2026-12-14 (plan DEC-504):** one request per photo, measured through a temporary tunnel to the development API (plan §9); pieces only if the test fails. Original question: does a slow upload count against Cloudflare's 125-second limit? | Plan |
| OQ-513 | **Resolved 2026-12-14 (plan DEC-507):** not kept. Original question: is the original file name kept, for downloading in Milestone 7? | Plan |
| OQ-514 | **Resolved 2026-12-14 (plan DEC-501, DEC-502, DEC-505, DEC-509):** Magick.NET, a mounted Windows folder, one worker with 3 tries, 26,214,400 bytes. Original question: the image library, storage layout, background work and retries, and the byte value of 25 MB. | Plan |
| OQ-515 | **Resolved 2026-12-17:** in [SPEC-006](../006-google-drive-backup/spec.md), to Google Drive, not encrypted by Family Memories, before real family photos. Original question: when, and in which specification, is the encrypted backup outside the house made (NFR-506)? | Maintainer |

## 10. Dependencies

- SPEC-004 implemented and verified (done).
- OQ-501 to OQ-509 answered (done); OQ-511 in the plan, OQ-510 before real use.
- The home server (SPEC-003, #67, #68), for release only.
- A backup outside the house (SPEC-006), before real family photos.

## 11. Change control

Approved on 2026-12-14. Approval authorizes `plan.md` and `tasks.md`, but no code yet. A change to a requirement needs a
new version and the maintainer's approval.

| Date | Version | Change |
|---|---|---|
| 2026-12-14 | 0.1.0 | First draft, from the maintainer's decisions of 2026-12-14 (issue #94). |
| 2026-12-14 | 1.0.0 | **Approved,** with no change to the requirements. OQ-510 moves to before real use (AT-517), and OQ-511 to the plan. |
| 2026-12-14 | 1.0.0 | Administrative: OQ-511 to OQ-514 marked resolved by the approved plan. No requirement or version change. |
| 2026-12-17 | 1.1.0 | NFR-506, AT-517, §2, §6, OQ-508 and OQ-515 follow the approved SPEC-006: the backup outside the house is in Google Drive and not encrypted by Family Memories. Real family photos still wait for it, and now also for a restore test. |
| 2026-12-24 | 1.2.0 | **Approved** by the project maintainer (SPEC-007 T7-206, issue #149): a middle rendition of about 1280 px (§2, FR-506, AT-505, OQ-504), because the large one is too heavy for Home on a phone (SPEC-007 NFR-701). |
