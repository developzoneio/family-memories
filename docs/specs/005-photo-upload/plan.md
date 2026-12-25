# SPEC-005 — Technical Plan: Photo Upload and Renditions

> **Milestone:** 4 — Photo upload and renditions  
> **Source of truth:** [spec.md](spec.md) — SPEC-005 v1.0.0, approved 2026-12-14  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-14 (stated in session; tracking issue #95);
> v1.1.0, v1.2.0, v1.2.1 and v1.2.2 approved 2026-12-15 (stated in session; issue #99); v1.2.3 approved in session;
> **v1.3.0 and v1.3.1 approved 2026-12-16** (stated in session; issue #103);
> **v1.4.0 approved 2026-12-17** (stated in session; issue #116);
> **v1.5.0 approved 2026-12-19** (stated in session; issue #138);
> v1.5.1 and v1.5.2 follow the approval of SPEC-007 and its plan, 2026-12-20 (issue #144);
> **v1.6.0 approved 2026-12-24** (stated in session; issue #149)<br>
> **Version:** 1.6.0<br>
> **Last updated:** 2026-12-24

## 1. How it works

```text
Browser ("Ảnh của tôi")                       API container                          Photo folder (server disk)
  choose up to 20 photos                         │                                      originals/yyyy/MM/<id>.<ext>
  checks type, size, count                       │                                      renditions/yyyy/MM/<id>-s.webp
        │ one POST per photo, 2 at a time        │                                      renditions/yyyy/MM/<id>-m.webp
                                                 │                                      renditions/yyyy/MM/<id>-l.webp
        └──────────────> POST /api/photos ───> check, store original ───────────────>   incoming/ (temporary)
                                                 │ row "Processing" in PostgreSQL
  asks every 3 s while                           v
  a photo is processing <── GET /api/photos/mine   background worker (2 at a time, 3 tries)
                                                   makes the three renditions ──────>
Manual backup (backup.ps1) ── database dump + new originals ──> external drive
```

The API answers as soon as the original is stored (FR-508). Renditions are made afterwards, in the same process.

## 2. Plan decisions

Decided by the maintainer on 2026-12-14 ("all recommended"). DEC-508, the side limit of DEC-509, and DEC-511 were decided
on 2026-12-15. DEC-503 and DEC-505 were revised in v1.3.0, and DEC-503 again in v1.3.1.

| ID | Decision | Why, and what was not chosen |
|---|---|---|
| DEC-501 | **Magick.NET** (`Magick.NET-Q8-AnyCPU` 15.x, Apache-2.0) reads JPEG, PNG and HEIC, and writes WebP. | Checked on 2026-12-14 in a Linux .NET 10 container: its built-in ImageMagick lists the `heic` and `webp` delegates, reads HEIC and writes WebP. Nothing to install in the image. NetVips' prebuilt libvips has no HEVC decoder; ImageSharp and SkiaSharp do not read HEIC. Ubuntu's `libheif` with its HEVC plugin is the fallback if a real iPhone photo does not decode (T-1, §9). Resolves OQ-B03 and part of OQ-514. |
| DEC-502 | **Photos live in a Windows folder mounted into the container,** `<photo-folder>`, by default `C:\FamilyMemories\photos`. | The folder inherits the protection already checked by C-05, and the backup copies it with ordinary Windows tools. If C: is not the large disk, the runbook places it on that disk with the same protection. A Docker volume would hide the files inside Docker's virtual disk. Resolves OQ-B04. |
| DEC-503 | **The backup copies only new originals.** An original that is neither on the server nor in the new database dump moves on the drive to `photos\deleted\<date>`, and is erased once it is older than the oldest kept database backup. **An original that the database still lists but the server lacks is lost, not deleted:** nothing is moved or erased, and the backup fails (§8). **An empty list of photos is not proof that all were deleted:** the maintainer confirms that case. **A copy on the drive counts as good only if its checksum matches the database.** | Every one of the 30 kept database backups can still be restored with all its photos (FR-516). Erasing at once would break older backups; never erasing would keep deleted photos forever. The database says which photos were deleted; a missing file alone does not, and the drive may hold the last copy. Resolves OQ-511. |
| DEC-504 | **One ordinary request per photo,** with upload progress. Uploading in pieces is added only if the slow-upload test fails (§9, R-501). | Simplest code that fits every limit of the path (spec §2). Resolves OQ-512, subject to the test. |
| DEC-505 | **The photo's state lives in its own row; one background worker in the API** handles 2 photos at a time, with 3 tries: at once, then 1 minute and 10 minutes after the first try. **A try is counted when the photo is claimed,** before rendering, so a try that is interrupted counts too. At startup it queues again every photo whose renditions are missing. | No separate job table yet (Backend Design MED-04 sketched a general one). Re-queuing at startup makes a restore need no extra step (FR-516). Counting at the claim gives every photo an end state. Resolves OQ-B05. |
| DEC-506 | **The page asks for news every 3 seconds** while one of its photos is processing, and stops otherwise. | Enough for FR-508. Pushed updates (SignalR) belong to the notifications decision (OQ-B08). |
| DEC-507 | **The original file name is not kept.** | Names often hold people's names or places (NFR-504). Milestone 7 names downloads from the date. Resolves OQ-513. |
| DEC-508 | **The HEIC test photo is generated,** laid out as phones store one: portrait, stored sideways with a rotation, in tiles. `tests/fixtures/photos/README.md` says how. **A real iPhone photo is checked with `check-photo` before T5-403**, outside the repository, and is never committed. JPEG and PNG test photos are made by the tests, including fake GPS data. | Magick.NET cannot write HEIC, so the tests cannot make one, and the maintainer has no iPhone at hand (2026-12-15). A generated file has no licence and no personal data (NFR-505), but does not prove that Apple's own files decode; the later check does (R-502). |
| DEC-509 | **Limits and quality:** 25 MB is 26,214,400 bytes; at most 100 megapixels and 20,000 px per side; WebP quality 75 for the small rendition, 80 for the middle one (DEC-513), 82 for the large. Renditions are converted to sRGB before their metadata is removed. | An iPhone's 48-megapixel photo passes, and so does a wide panorama, which the earlier limit of 12,000 px refused. Converting first keeps iPhone colours (Display P3) right once the colour profile is gone. Resolves the rest of OQ-514. |
| DEC-510 | **Full screen in this milestone is a plain dialog** showing the large rendition. | The photo viewer chosen for later (Frontend Design FTC-20, yet-another-react-lightbox) arrives with the timeline in Milestone 5, where swiping between photos matters. It then replaces this dialog too (SPEC-007 plan DEC-709). |
| DEC-511 | **A `check-photo <photo> [<new WebP file>]` command in the API**, started like `set-admin`, uses the rendition renderer on one HEIC photo. It reports the upright size and the large WebP, and writes that WebP only to the file named. It needs no database, and no page or route reaches it. | T-1 must prove the renderer that is really released. |
| DEC-512 | **Uploads stop while the photo disk has less than 10 GiB free** (10,737,418,240 bytes). Below 50 GiB, the Admin page gives an early warning. Both values are fixed in the code. | R-511. 10 GiB holds about 400 of the largest photos, so uploads already on their way and renditions still fit, and Windows, Docker and the database keep room when they share the disk. 50 GiB is about one year of photos (QLT-01a). A setting was not chosen: nobody needs to change it, and a wrong value would remove the protection. An email was not chosen: the site sends none. |
| DEC-513 | **A middle rendition of 1280 px,** for photos as wide as a phone. Photos that are stored already get it at the next start, like any missing rendition (DEC-505). | Measured in SPEC-007 T7-206: a phone loaded the large rendition of about 500 kB, although it shows about 1080 px. Common phones need up to 1170 px (390 px at scale 3), so 1080 would not be enough. The one start at which all photos are processed again is acceptable while there are no real photos (NFR-506). |

## 3. Data

**`photos`** — one row per photo. People are never deleted (SPEC-004 §7), so a photo always keeps its uploader (FR-513).

| Column | Notes |
|---|---|
| `id` | UUID version 7; also the file name |
| `uploader_id` | `members.id`; deleting a member is refused while they have photos |
| `created_at` | When the original was stored |
| `original_format` | `jpeg`, `png` or `heic`, from the file's content |
| `original_bytes`, `original_sha256` | Checked by AT-504. The backup compares the checksum of each new copy and of any copy it offers for copying back, and the size of every copy (§8) |
| `width`, `height` | Of the photo turned upright, filled in with the renditions |
| `renditions_bytes` | All renditions together, for the Admin's space display |
| `state` | `Processing`, `Ready` or `Failed` |
| `attempts`, `next_attempt_at`, `locked_until` | Background work (§6); `attempts` counts the tries started |
| `failure` | A short code: `undecodable`, `storage` or `interrupted`; never image data or a file name |

An index on `(uploader_id, created_at)` serves "Ảnh của tôi"; one on `(state, next_attempt_at)` serves the worker.
Deleting a photo deletes its row and its files (§5).

## 4. Files

- `<photo-folder>` is mounted at `/data/photos`; the setting `Photos:Folder` names it. At startup the API stops with a
  clear message, which names the folder, if the setting is missing or not a full path, or if the folder does not exist
  or cannot be written (Backend Design CFG-02). It never creates the folder itself. `set-admin`, `check-photo` and the
  migrations do not need it.
- `originals/yyyy/MM/<id>.<jpg|png|heic>`, `renditions/yyyy/MM/<id>-s.webp`, `<id>-m.webp` and `<id>-l.webp`, by
  `created_at` in UTC.
- Files are written under `incoming/` and then renamed into place, so a half-written file is never served or backed up.
  Leftovers in `incoming/` older than one day are deleted at startup; one that cannot be deleted is a warning in the
  log and does not stop the API.
- Locally, the folder is set in .NET user secrets, outside the repository. Tests use a new temporary folder each.

## 5. API

Every route requires a session (SPEC-004 §4); a change also requires the `X-Family-Memories` header. The existing test
that lists every route therefore covers these too (FR-514).

| Route | Who | Does |
|---|---|---|
| `POST /api/photos` | Signed in | Stores one photo (`multipart/form-data`, field `photo`); answers 201 with its ID and state |
| `GET /api/photos/mine` | Signed in | The person's photos, newest first: ID, state, width, height |
| `GET /api/photos/{id}/small`, `/medium`, `/large` | Signed in | The rendition, `image/webp`; 404 while it does not exist |
| `POST /api/photos/{id}/retry` | Uploader | A `Failed` photo goes back to `Processing` with its tries reset |
| `DELETE /api/photos/{id}` | Uploader or Admin | Deletes the row, then the files |
| `GET /api/admin/storage` | Admin | Bytes used by originals and renditions, bytes free on the photo disk, and the `level` of that space: `Enough`, `Low` or `Stopped` (DEC-512) |

- **Checking an upload:** the request may hold at most 27,262,976 bytes (the photo plus 1 MiB for the form); more gets
  413. The file is streamed to `incoming/` while its SHA-256 is computed. Its first bytes decide its format: JPEG, PNG,
  or an HEIF `ftyp` box with the brand of an HEVC still image (`heic` or `heix`, not an image sequence); anything else
  gets 415, whatever its name (NFR-503). Magick.NET then reads only the header, with the format set explicitly, so a
  file is never handed to another decoder. The metadata it may load is bounded (§6). Reading the header applies no
  resource limit, so the application itself compares the size with DEC-509: over 100 megapixels, over 20,000 px on a
  side, or unreadable gets 422. A photo that §6 would refuse for its size is therefore never stored. Refusals are
  Problem Details with a `code` that the page translates (FR-502): `photo_missing` (400, not exactly one whole photo,
  or a form boundary of more than 70 characters, the limit of RFC 2046), `photo_too_large` (413),
  `photo_format_unsupported` (415) and `photo_unreadable` (422, for damage and for both size limits). When a request is
  far over its limit, the server can close the connection before the browser reads the answer, so the page checks the
  size first (§7).
- **Storing:** the original is moved into place first and its row saved next, so a photo in the database always has
  its original. If saving the row fails, the original is kept and its ID logged, because the database may have saved
  the row all the same. Once the whole photo has arrived, storing finishes even if the person has disconnected.
- **Serving:** renditions are sent with `Cache-Control: private, max-age=31536000, immutable`, since a rendition never
  changes under the same address, and `X-Content-Type-Options: nosniff`. Every other answer under `/api`, including the
  404 of a missing rendition, keeps the `no-store` of SPEC-004. Originals are not served in this milestone (Milestone 7).
- **Who sees what:** any person with access may fetch any rendition. The page lists only their own photos (FR-510).
  Milestone 5 changes this: a photo that is not posted is then served to its uploader only (SPEC-007 FR-715),
  and deleting a photo also covers posted ones (SPEC-007 plan §5).
- **Deleting** someone else's photo, or retrying it, gets 404 for a member, as if it did not exist. The Admin may delete
  any photo (FR-512); no page offers it before Milestone 5. A file that cannot be deleted after its row is gone is
  logged as an error with the photo's ID, for the maintainer to delete; the answer is still 204.
- **Retrying** a photo that has not failed changes nothing and also gets 204, so a second tap is harmless.
- **Space:** the used bytes are added up from the database, the free bytes come from the disk of the photo folder.
- **Reserve (DEC-512):** the free space is read when an upload starts. With less than the reserve, the photo is refused
  with 507 and the code `photo_storage_full`, and nothing is written. The server still reads the request to its end, and
  throws it away, before it answers: if it answered earlier, the connection could close first, and the page would blame
  the person's network. Exactly the reserve is enough. An upload that has started is never stopped, so uploads at the
  same time can go slightly below the reserve. Each refusal logs a warning with the free bytes only. Listing, viewing,
  retrying, deleting and making renditions continue. Uploads resume by themselves once there is enough space. If the
  free space cannot be read, the upload fails as any unexpected error does.

## 6. Renditions

- A `BackgroundService` in the API claims up to 2 photos whose `state` is `Processing` and whose `next_attempt_at` has
  passed, with `FOR UPDATE SKIP LOCKED`. The claim increments `attempts` and sets `locked_until` to 5 minutes later, and
  is committed before rendering starts. A photo claimed by a process that stopped is therefore taken up again, with one
  try used. It checks every 5 seconds, and at once after an upload.
- **Interrupted tries:** a photo is never claimed a fourth time. One that has used its 3 tries, and whose last claim has
  expired, becomes `Failed` with the code `interrupted`; the uploader can try again (FR-509). A photo that is still being
  rendered keeps its row locked, and is left alone. When the API is stopped in the ordinary way, a photo being rendered
  is still saved if it finishes before the process ends; otherwise that try counts as interrupted.
- **The lock while rendering** becomes weaker in Milestone 5 (`FOR NO KEY UPDATE`), so that a photo can be posted while its
  renditions are made. A second worker is still kept out, and a deletion still waits (SPEC-007 plan DEC-702).
- **Unexpected errors:** any error in the worker, other than its own cancellation at shutdown, is logged with a fixed
  message, without the text of the exception, and the worker continues after the next 5 seconds. It never stops the API.
- **Metadata is bounded on every read,** for the header at upload and for rendering. A photo with more is refused as
  unreadable, or rendered without the excess. Ordinary colour profiles and EXIF data stay well below the bound. The values
  live next to the other limits in the renderer, and are set from measurements. For HEIC, the check at upload covers the
  colour properties (`colr`) as well as the item locations (`iloc`): together they may hold at most the same bytes as
  the expanded metadata of a PNG (v1.5.0).
- For each photo: read the original with its format given explicitly and Magick.NET's resource limits set (20,000 px per
  side, 100 megapixels, 1 GiB of memory, no temporary disk files). The library refuses a photo that equals its area limit,
  so that setting is 100,000,001. The limits hold for the whole process: both photos share the 1 GiB. Then
  shrink to 2048 px on the long edge, never enlarging; turn it upright; convert to sRGB; remove every profile and
  metadata; write WebP 82; shrink those pixels to 1280 px and write WebP 80; shrink again to 400 px and write WebP 75,
  never enlarging (FR-506, FR-507, DEC-509, DEC-513).
  Shrinking first lets two rotated 100-megapixel photos render together within the shared pixel-cache limit.
- When the decoder can recover a cut-off JPEG or HEIC, use those pixels. Missing areas may be blank or grey. JPEG can
  report a warning and HEIC can decode without one. A cut-off PNG that cannot be decoded fails. Keep the original
  in every case.
- Write the three WebPs to separate temporary files in `incoming/` before moving them to their final paths in
  `renditions/`. Each move replaces the old file. Only mark the photo `Ready` after all moves succeed.
- Success sets `Ready`, the dimensions and `renditions_bytes`. A failure plans the next try; after the third it sets
  `Failed` with a short `failure` code (FR-509). Logs name the photo ID and the code only (NFR-504).
- At startup, every `Ready` photo whose rendition files are missing goes back to `Processing` with its tries reset
  (DEC-505). At 10,000 photos a year this checks a few tens of thousands of files, in seconds. This also gives the photos
  from before v1.6.0 their middle rendition: they show "Đang xử lý" once, after that release.

## 7. Frontend

| Address | Who | Shows |
|---|---|---|
| `/my-photos` | Signed in | "Ảnh của tôi": the "Thêm ảnh" button, then the person's photos |
| `/admin` | Admin | Also the space used by photos and the free space, above the list of people |

- A menu entry **Ảnh của tôi** opens the page.
- Choosing uses **react-dropzone 20** (Frontend Design FTC-19): a button everywhere, and dropping files on a computer.
  The file picker accepts `image/jpeg, image/png, image/heic, image/heif, .heic, .heif`. Naming HEIC matters: given only
  JPEG, an iPhone converts its photos to JPEG and the original is lost (FR-505).
- The page refuses more than 20 photos, a file over 26,214,400 bytes, and a type it can tell is wrong, before sending
  (FR-502, FR-503). It sends 2 photos at a time, each with its own progress bar and a "Thử lại" button if it fails
  (FR-504). Progress needs `XMLHttpRequest`, since `fetch` reports no upload progress; it lives in the single HTTP
  module `src/api/http-client.ts` (Frontend Design INT-03).
- Tiles show the small rendition, "Đang xử lý", or "Không xử lý được ảnh này" with "Thử lại" and "Xóa". The list is
  fetched with TanStack Query and fetched again every 3 seconds while a tile is processing (DEC-506). Tapping a tile
  opens the large rendition in a full-screen dialog (DEC-510). Deleting asks for confirmation with the existing
  `ConfirmDialog`.
- Leaving the page while photos are being sent asks for confirmation.
- **When the server answers `photo_storage_full`,** the photo shows "Trang web đang tạm ngừng nhận ảnh vì ổ đĩa sắp đầy.
  Bạn hãy báo cho người quản trị." The photos still waiting are not sent, and show the same text. Each keeps "Thử lại".
- **The Admin page** shows a message above the space display. `Low`: "Ổ đĩa sắp đầy. Khi còn dưới 10 GiB, trang web sẽ
  ngừng nhận ảnh." `Stopped`: "Trang web đang tạm ngừng nhận ảnh vì ổ đĩa còn dưới 10 GiB. Hãy giải phóng chỗ trống
  trên ổ đĩa."

## 8. Server, backup and restore

**Compose:** the `app` service mounts `${FM_PHOTO_FOLDER:-./photos}` at `/data/photos` and sets `Photos__Folder`.
`FM_PHOTO_FOLDER` lives in the same `.env` file as `FM_COMMIT`. `app` drops all Linux capabilities, cannot gain
privileges (`no-new-privileges`), and has a memory limit of **4 GB** (v1.5.0; 3 GB before). The independent check of
issue #118 measured up to 2.9 GB for two damaged progressive JPEGs that claim 100 megapixels, rendering together:
Magick.NET's 1 GiB limit does not cover the decoders' own buffers. The Docker host of the server has about 31 GB.

**Photo folder at release:** `release.ps1` starts the database, then creates the photo folder if it is missing, but only
while the database has no photos (or no `photos` table yet). If it has photos, the release stops and names the folder: it
is mistyped, or its disk is missing.

**Backup (`backup.ps1`, FR-515, DEC-503):**

1. Compare the time of this backup with the names of the dumps on the drive. If one has the same or a later time, stop
   before making a dump: the clock is wrong now, or was wrong then. Then delete what interrupted runs left behind, which
   is only `.partial` files of dumps and `photos\.copy-*` folders. One that cannot be deleted is a warning.
2. Dump the database, as today, and read the list of photos from the dump. **If it lists none, but `photos\originals`
   holds some, stop:** the database is probably empty by mistake, as on a replaced server before its restore. This dump is
   not kept, because it would push a good one out of the newest 30. If every photo really was deleted, the maintainer runs
   `backup.ps1` once by hand with `-AllPhotosDeleted`. `release.ps1` does not offer that switch.
   **The same applies when step 6 would move more than half of the copies in `photos\originals`, and more than 20 of
   them** (v1.5.0): a database restored from the wrong dump, or a replaced server with a few test photos, would
   otherwise send every copy to `deleted`, where step 7 erases them later. `-AllPhotosDeleted` also confirms such a
   large deletion.
3. Copy the originals that the dump lists from `<photo-folder>\originals` to `<backup-folder>\photos\originals` with
   `robocopy`: only files not there yet, never overwriting. Each new copy is compared with the SHA-256 in the dump before
   it takes its final name. If it differs or did not arrive, the server file itself is read, because neither the copy nor
   `robocopy`'s result says which side is wrong:

   | Server file | What the backup does |
   |---|---|
   | Matches the dump | Copies it once more. If that copy differs too, the problem is the **copy**, and the message says that the original on the server is good. If no copy can be written at all, the drive has failed |
   | Differs from the dump | Problem: the original is **damaged** |
   | Cannot be read | Problem: the original is **unreadable**. The other photos are still copied |
   | Is gone | Continues with step 4 |

   A failure of the drive fails the whole backup and its ping, and keeps no dump, as a failed dump does. So does a folder
   of the server that cannot be listed. A photo uploaded after the dump is copied and checked by the next backup.
4. Look for other problems. For each photo in the dump whose original is missing on the server, ask the running database:
   - its row is gone: it was deleted during the backup. A copy on the drive stays where it is, and the next backup moves
     it. If there was no copy yet, the backup only warns: restoring this dump shows that photo as failed;
   - its row is still there: the original is **lost**, also when a copy is in `photos\originals` or `photos\deleted`.

   An older copy with the wrong size is a problem too.

   **Before step 7 erases a copy that is still needed** (v1.5.0): for each photo that the dump lists and that also has a
   copy in a `photos\deleted\<date>` folder that step 7 would erase in this run, both that copy and the one in
   `photos\originals` are compared with the SHA-256 of the dump. This happens after an original was copied back from
   `deleted`, so it is rare and costs little.

   | Copy in `originals` | Copy in `deleted` | What the backup does |
   |---|---|---|
   | Matches | Any | Nothing more; step 7 may erase the one in `deleted` |
   | Differs or is missing | Matches | Puts the good copy in `originals` in place of the bad one, with a warning |
   | Differs or is missing | Differs | Problem: the copy on the drive is **damaged**; the message says whether the server file matches |

   For a lost, damaged or unreadable original, the message names a copy on the drive **only if its SHA-256 matches the
   dump**. The backup looks in `photos\originals` and in every `photos\deleted\<date>`. If there are copies but none
   matches, or none can be read, the message says so.
5. If there is a problem, **keep the new dump, but move and erase nothing,** neither originals nor older dumps. Name the
   photo IDs and fail, with the failure ping. One bad photo then does not stop the backups of the database.
6. Otherwise, move each original on the drive that is neither on the server nor in the dump to
   `photos\deleted\<yyyyMMdd>\`, keeping its path.
7. Keep the newest 30 dumps, and erase `photos\deleted\<date>` folders older than the oldest of them.

Renditions are not copied. A release stops while the backup reports a problem, because the backup is one of its steps.

**Copying an original back (runbook Section 4):** the maintainer first checks `FM_PHOTO_FOLDER`, then compares the server
file and every copy on the drive with the checksum in the database. Only a matching copy is copied back, and it is compared
again on the server. A damaged server file is renamed first, not overwritten. Only `photos\originals` and
`photos\deleted\<date>` are searched, never a `.copy-*` folder. Only if nothing matches does the uploader delete the photo
on the site and upload it again; that also deletes its renditions, which may be the last usable version. The runbook
computes each checksum with .NET's SHA-256 directly; if a file cannot be read, or the checksum cannot be computed, the
command stops and says why, instead of reporting that no copy matches (v1.5.0).

**Photo folder with other letters:** the scripts read Docker's answer as UTF-8, whatever the code page of the console, so
`FM_PHOTO_FOLDER` may contain Vietnamese letters. If the backup does not find the folder, its message names it.

**Restore (runbook Section 5):** after the database, copy `photos\originals` and every `photos\deleted\<date>` from
the drive into `<photo-folder>\originals`, without overwriting. Then compare every original with the checksum in the
restored database, not only that it exists. One that differs is replaced by a matching copy from another of those folders;
if there is none, it is renamed `.damaged-<time>` and its ID is reported, so that the next backup reports it as lost
(v1.5.0). Then start the application. The worker makes the missing renditions (DEC-505), and
the restored site shows "Đang xử lý" until it has finished. Originals that the restored database does not know stay on
disk and are never shown. A drill does the same in a separate folder. A restored database without photos, while the drive
has originals, is reported as a wrong choice of dump, not as a success.

**A replaced server** makes its first release with a new, empty backup folder, because step 2 would otherwise stop that
release: its database is still empty. This also keeps empty dumps out of the real backup folder. The restore then uses a
dump from before the failure, and the real folder is used again from the next backup on.

**Runbook:** Step 4 adds `photos\` to the backup folder; a new step creates `<photo-folder>`; Section 5 adds the photo
copy; the checklist adds C-17 (`<photo-folder>` is protected like `C:\FamilyMemories`) and C-18 (free space on the photo
disk and the backup drive covers a year, OQ-510). C-16 changes to: no real family photos before the backup outside the
house exists (NFR-506). v1.3.1 changes Section 4 (the new messages, copying back, a wrong clock, and `-AllPhotosDeleted`,
which the next backup needs once the invented photos of a release test are deleted), Section 5 (the restore above) and
the row for a dead server.

**Release and rollback:** the release adds one table and changes nothing existing. Rolling back leaves the table and
the folder unused; nothing is deleted. The scripts in `C:\FamilyMemories` are never rolled back: runbook Step 3 is not
repeated for an older version, because that would bring back an older `backup.ps1`.

**No release between Slice 1 and Slice 4.** From T5-103 the API stops without `Photos:Folder`, and the server's Compose
file sets it only in Slice 4 (#102). A version of `main` from in between would take the site down, so none is released to
the server until #102 is merged (R-508).

## 9. Tests

**This workstation is also the live server.** Every test below uses its own temporary folders, a separate Compose
project and invented photos. None touches `C:\FamilyMemories`, the production containers, the backup drive E: or the
scheduled tasks. Script tests run on a copy of the scripts whose drive, folder and Compose names are replaced.

- **T-1, first:** the committed HEIC photo is decoded inside the production image by `scripts/verify-image.sh`, upright
  and with the expected size, with the command of DEC-511. If it fails, the plan switches to Ubuntu's `libheif` (DEC-501)
  before anything else is built. A real iPhone photo follows before T5-403 (DEC-508).
- **Backend unit tests:** recognizing formats from their first bytes, paths, the order of retries.
- **Limits (v1.3.0):** photos with oversized metadata, at upload and in the worker, with the peak memory recorded, and
  ordinary photos with a colour profile and EXIF data; a worker that dies while rendering uses up a try, and after the
  third the photo is `Failed` and not claimed again; an ordinary shutdown during rendering; a database outage longer than
  5 seconds with the worker running, after which readiness and renditions recover without a restart; a form boundary of 70
  and of 71 characters; the production image under its new limits, writing to a mounted folder.
- **Backend integration tests** against PostgreSQL and a temporary folder: upload, list, serve, retry and delete; refused
  files (too large, renamed, unsupported, 21 photos are a page check); checksums (AT-504); orientation and the absence
  of GPS data in renditions (AT-505); a file that cannot be decoded fails after 3 tries with a controlled clock (AT-506);
  a PNG header claiming 100,000 × 100,000 px is refused and the API keeps running (AT-514); missing renditions are made
  again at startup (AT-511); logs hold no file name (AT-515).
- **Frontend:** component tests with MSW, and browser tests at 360, 768 and 1280 px with a simulated API, for choosing,
  progress, retry, states, the dialog and deleting (AT-503, AT-506, AT-507, AT-516).
- **Backup script:** on a copy as described above: only new originals copied, deleted ones moved and later erased, a
  failed copy fails the backup (AT-511). Also: a lost original fails every later backup while its copy stays; a photo
  deleted during the backup does not fail it; a damaged original is reported; an empty or wrong photo folder moves and
  erases nothing; a first release without a `photos` table or a folder works; a release with photos but without the
  folder stops; a restore still finds every original.
- **Backup script (v1.3.1),** in Windows PowerShell 5.1. Each test is first seen failing with the scripts of `581b934`:
  - a copy corrupted on the way once is copied again and the backup succeeds; corrupted every time, it is reported as a
    copy problem, and the original is not blamed;
  - a lost original with a corrupt copy in `originals` and a good one in `deleted`: the good one is named. With only
    corrupt copies, none is named;
  - an empty database with originals on the drive: the backup fails, and moves, erases and keeps nothing; with
    `-AllPhotosDeleted`, they move to `deleted`;
  - a clock behind the newest dump: nothing is dumped, moved or erased;
  - one unreadable original is named, the others are copied and the dump is kept; a failing drive still fails the backup;
  - a photo folder with Vietnamese letters, in the backup and in a release.

  Also: leftovers of interrupted runs are deleted, and nothing else is. The runbook's commands never copy back or restore
  a corrupt copy, and a replaced server can be released and restored. The earlier cases of this list still pass.
- **Reserve (v1.4.0),** with a simulated free space; no test fills a real disk:
  - one byte below the reserve, an upload gets 507 with its code, also when the photo is 25 MB, and leaves no file and no
    row; with exactly the reserve it is stored;
  - below the reserve, listing, viewing, retrying, deleting and renditions still work, and an upload works again once
    there is space;
  - the log holds the free bytes, and no file name;
  - the Admin gets each `level`, at and just below both values;
  - the page shows the text, does not send the waiting photos, and can send them again later; the Admin page shows each
    message. Browser tests at 360, 768 and 1280 px.
- **Review findings (v1.5.0, issue #138).** Each test is first seen failing with `main` at `9626eea`:
  - a HEIC whose colour property is larger than the bound is refused at upload with `photo_unreadable`, before it is
    decoded; an ordinary HEIC with a colour profile is still stored;
  - the `app` service of `infra/home-server/compose.yml` has a 4 GB limit (a repository check); two damaged progressive
    CMYK JPEGs claiming 100 megapixels render together in the production image under that limit, with the peak recorded
    in the pull request;
  - a lost original, a damaged copy in `originals` and the only good copy in a `deleted` folder that step 7 would erase:
    the good copy goes to `originals`, and is not erased. With no good copy, the backup reports it and erases nothing;
  - one test photo in the database and 30 copies on the drive: the backup stops and keeps no dump; 20 of 30 or 10 of 12
    copies to move still work; `-AllPhotosDeleted` moves them;
  - the runbook's copy-back, started from a PowerShell 7 window and with a locked file, stops and says why, and never
    reports a good photo as having no good copy;
  - a restore with only damaged copies of a photo leaves no file under its real name, and the next backup reports it.

  The earlier backup cases still pass.
- **Slow upload (AT-513, R-501):** the local API is published for an hour through a temporary Cloudflare tunnel
  (`cloudflared tunnel --url`), with no account and no change to the site's tunnel, and a 25 MB photo is sent with the
  browser's upload speed limited to 2 Mbit/s. No real photo is used. It runs on this workstation, by decision of the
  maintainer (2026-12-14): it publishes the development API only, never the production containers.
- **On a phone (AT-516):** the maintainer chooses photos from an iPhone and an Android phone.

## 10. Traceability

| Requirement | Design | Evidence |
|---|---|---|
| FR-501, FR-514 | §5 | AT-501, AT-510 |
| FR-502, FR-503, NFR-503 | DEC-509, §5, §7 | AT-502, AT-514 |
| FR-504, NFR-501 | DEC-504, §7 | AT-503, AT-513 |
| FR-505 | §4, §5 | AT-504 |
| FR-506, FR-507 | DEC-501, DEC-509, DEC-513, §6 | AT-505 |
| FR-508, FR-509 | DEC-505, DEC-506, §6, §7 | AT-506 |
| FR-510 | §5, §7, DEC-510 | AT-507 |
| FR-511, FR-512 | §5 | AT-508 |
| FR-513 | §3 | AT-509 |
| FR-515, FR-516 | DEC-503, DEC-505, §8 | AT-504, AT-511 |
| FR-517 | §5, §7 | AT-512 |
| NFR-502 | DEC-505, §6 | AT-513 |
| NFR-504, NFR-505 | DEC-507, DEC-508, §6, §9 | AT-515 |
| NFR-506, NFR-508 | §8 (C-16, C-18) | AT-517 |
| NFR-507 | §7 | AT-516 |

## 11. Risks

| ID | Risk | Response |
|---|---|---|
| R-501 | A slow upload counts against Cloudflare's 125 seconds | The test of §9; if it fails, photos are sent in 5 MB pieces |
| R-502 | Magick.NET does not decode a real iPhone photo | T-1 proves the decoder with a generated photo; a real one is checked before T5-403 (DEC-508). The fallback is Ubuntu's `libheif` (DEC-501); only one class uses the library |
| R-503 | Magick.NET bundles an LGPL HEVC decoder (libde265) in an image that is published | Acceptable for a non-commercial family project; the image is not sold. Its licence notices are kept |
| R-504 | Docker Desktop's mounted Windows folders are slower, and may not report the disk's free space correctly | Photos are written once and read rarely; T-1 also checks writing and the free space reported in the container |
| R-505 | A hostile image reaches a decoder | The format is taken from the first bytes and passed explicitly; resource limits on every read (§5, §6) |
| R-506 | Tests touch the live server, since the development computer is the server | Separate folders, Compose project and script copies only (§9) |
| R-507 | A restore of an older database leaves originals it does not know | They stay unused on disk (§8); a cleanup can come later |
| R-508 | A version between Slice 1 and Slice 4 is released, and the site does not start | No release until #102 is merged (§8); the pull requests of #99 to #101 say so |
| R-509 | A photo that renders slowly makes other photos wait, since rendering has no time limit | Accepted: 2 photos at a time, and the site stays usable meanwhile |
| R-510 | Renditions stay in the browser's cache after signing out | Accepted: §5 chose this caching for speed; a shared computer needs its browser data cleared |
| R-511 | Photos fill the server's disk | Uploads stop at a reserve, and the Admin page warns earlier (DEC-512, §5, §7; issue #116). **Required before any real family photo.** If the photos have a disk of their own, the reserve does not protect the disk of the database; the Admin sees only the photo disk, and C-18 also covers the backup drive |
| R-512 | A copy on the drive is damaged after it was checked, while the server file is good | Accepted (issue #138): it is found when it is needed, or before its last good copy would be erased (§8 step 4). The copy in Google Drive (SPEC-006) is a second copy. A full check of every copy would read the whole drive at each backup |

## 12. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-14 | 0.1.0 | First draft, from the maintainer's decisions of 2026-12-14 ("all recommended"). |
| 2026-12-14 | 1.0.0 | **Approved** by the project maintainer, who chose to keep the slow-upload test on this workstation (§9). |
| 2026-12-15 | 1.1.0 | Corrections found while preparing Slice 1 (issue #99): 20,000 px per side instead of 12,000, checked at upload (DEC-509, §5, §6); the `check-photo` command (DEC-511); which answers may be cached (§5); no release between Slice 1 and Slice 4 (§8, R-508). **Approved** by the project maintainer. |
| 2026-12-15 | 1.2.0 | The HEIC test photo is generated, and a real iPhone photo is checked before T5-403 (DEC-508, R-502, §9); `check-photo` can write its WebP to a file (DEC-511). **Approved** by the project maintainer. |
| 2026-12-15 | 1.2.1 | Clarified while building T5-102 and T5-103: the tries are counted from the first one (DEC-505); HEIC image sequences are refused (§5); `Photos:Folder` must be a full path, and a leftover that cannot be deleted does not stop the API (§4). **Approved** by the project maintainer. |
| 2026-12-15 | 1.2.2 | Clarified while building T5-104 and T5-105 (§5): the codes of refusals, with one for everything that gets 422; the original is kept when its row cannot be saved; storing finishes after a disconnection; retrying a photo that has not failed; a file that cannot be deleted; where the used space comes from. **Approved** by the project maintainer. |
| 2026-12-15 | 1.2.3 | Shrink before orientation and colour conversion, keep decodable pixels in cut-off photos, and stage both WebPs before replacing them (§6). Use the renderer in `check-photo` (DEC-511). Slice 2 uses two pull requests (tasks §1). **Approved** by the project maintainer. |
| 2026-12-16 | 1.3.0 | An original is archived only when the database no longer lists it, and a lost one fails the backup while the dump is kept; new copies are compared by checksum (DEC-503, §3, §8). A try is counted when it starts, and an interrupted photo ends as `Failed` (DEC-505, §6). Image metadata is bounded on every read; worker errors never stop the API (§5, §6). Form boundary of at most 70 characters (§5). Limits for the `app` container, and when a release may create the photo folder (§8). Tests and risks R-509 … R-511 (§9, §11). **Approved** by the project maintainer. |
| 2026-12-16 | 1.3.1 | Corrections from the re-check of T5-501 (issue #103). The server file decides whether an original or its copy is bad; only a copy with the right checksum is offered, copied back or restored; one unreadable original no longer costs the whole backup; an empty database or a wrong clock stops the backup before anything is moved or erased; leftovers are deleted; the photo folder may have Vietnamese letters; the first release of a replaced server uses an empty backup folder; scripts are never rolled back (DEC-503, §3, §8, §9). **Approved** by the project maintainer. |
| 2026-12-17 | 1.4.0 | Uploads stop before the photo disk is full, and the Admin page warns earlier (DEC-512, §5, §7, §9, R-511; issue #116). **Approved** by the project maintainer. |
| 2026-12-19 | 1.5.0 | Findings of the independent review of issue #118 (issue #138): the `app` limit is 4 GB; HEIC colour properties are bounded (§6, §8); a copy that is still needed is checked before it is erased; a large deletion needs `-AllPhotosDeleted`; the runbook stops when it cannot compute a checksum; the restore renames a damaged original (§8, §9, R-512). **Approved** by the project maintainer. |
| 2026-12-20 | 1.5.1 | §5 names SPEC-007 FR-715, which changes who may fetch a rendition in Milestone 5. Nothing changes in Milestone 4. |
| 2026-12-20 | 1.5.2 | Follows the approved SPEC-007 plan: the photo viewer (DEC-510), deleting posted photos (§5) and the lock while rendering (§6) change in Milestone 5. Nothing changes in Milestone 4. |
| 2026-12-24 | 1.6.0 | **Approved** by the project maintainer (SPEC-007 T7-206, issue #149): a middle rendition of 1280 px (DEC-513, DEC-509, §1, §3 to §6). |
