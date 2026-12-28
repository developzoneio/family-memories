# SPEC-007 — Implementation Tasks

> **Milestone:** 5 — Photo posts and timeline, with comments and reactions  
> **Source:** [plan.md](plan.md) v1.0.0 and [spec.md](spec.md) v1.0.0  
> **Status:** **Approved v1.1.1** — project maintainer, 2026-12-28 (stated in session); v1.1.0 approved 2026-12-28; v1.0.0 approved 2026-12-20 (tracking issue #153), Gate C exit  
> **Version:** 1.1.1  
> **Last updated:** 2026-12-28

## 1. How to use this document

This file defines the tasks; their status is the checklist of each slice issue. The rules of [SPEC-001
tasks](../001-project-foundation/tasks.md) §1 apply (size, test first, change control), with these differences:

1. **IDs** are `T7-<slice><nn>`.
2. **Who** is **A** (the assistant, in this repository) unless **M** (the maintainer) is named.
3. **Test first:** every task that changes code starts with a test that fails for the expected reason.
4. **Evidence** goes in the issue as a short result. Photos, names, captions and comments are invented, also in
   screenshots.
5. **Code is built and tested on the development computer and in CI.** The home server's computer runs none of it; only
   M releases to it (plan §9).
6. **No real family photo** is uploaded until SPEC-006 AT-608 has passed (NFR-706).
7. **Every merge leaves a site that works.** A page gets its menu entry only when it is finished, and a post card shows
   comments and reactions from Slice 4 on. M may therefore release after any slice, but does not have to before T7-504.

## 2. Slice overview

| Slice | Tasks | Depends on | Pull requests |
|---|---|---|---|
| 1 — Posts in the API (#148) | T7-101 … T7-105 | — | T7-101 and T7-102; T7-103 … T7-105 |
| 2 — Home (#149) | T7-201 … T7-206 | Slice 1 | T7-201; T7-202 and T7-203; T7-204 … T7-206 |
| 3 — Timeline (#150) | T7-301 … T7-303 | Slice 2 | One |
| 4 — Comments and reactions (#151) | T7-401 … T7-404 | Slice 2 | T7-401 and T7-402; T7-403 and T7-404 |
| Acceptance (#152) | T7-501 … T7-505 | Slices 3 and 4 | T7-501; fixes from T7-502; T7-505 |
| Performance (after the first release) | T7-601 … T7-603 | T7-504 | Decided then |

Slices 3 and 4 do not depend on each other. The issue of a slice is closed by its last pull request.

## 3. Slice 1 — Posts in the API

### T7-101 — Tables and the worker's lock

- **Files:** Domain (posts), Infrastructure, one migration, `PhotoRenditionQueue.cs`, integration tests
- **Do:** the four tables of plan §3 with their keys and indexes. The worker locks with `FOR NO KEY UPDATE` while it
  renders (DEC-702).
- **Done when:** tests prove that a photo fits in one post only; that deleting a post keeps its photos; that a member
  with posts cannot be deleted; that the production database role can use the tables but not change them. A photo can be
  linked while the worker renders it, which fails with the old lock. A second worker is still kept out, a deletion still
  waits, and the earlier worker tests pass.
- **Traces:** FR-702, FR-708, FR-717 · plan §3, §6, DEC-701, DEC-702, R-702

### T7-102 — Who may open a photo

- **Files:** Application and Api (photos), integration tests
- **Do:** the rule of plan §4 for both renditions.
- **Done when:** a photo that is not posted is served to its uploader, and gets the same 404 as an unknown photo for
  another member and for the Admin; with a link to a post, everyone with access gets it. A refusal is never cached. No
  route returns an original, and the served copies hold no location or camera data.
- **Traces:** FR-715, FR-716, NFR-708 · plan §4, §6, DEC-707

### T7-103 — Making a post

- **Files:** Domain, Application, Infrastructure, Api, unit and integration tests
- **Do:** `POST /api/posts` with the steps and refusals of plan §5; the rules for text and dates of §4; request IDs
  (DEC-705).
- **Done when:** posts with 1 and 20 photos work for a member and the Admin; each refusal of plan §5 has a test, also at
  the exact limits; the date is right at 16:59 and 17:00 UTC; the same request twice, at the same moment and one after
  the other, makes one post, and with other content gets 409; a captured log holds no caption or name.
- **Traces:** FR-701 … FR-704, FR-710, NFR-702 … NFR-704 · plan §4, §5, DEC-705, DEC-708

### T7-104 — Reading posts

- **Files:** Application, Infrastructure, Api, integration tests
- **Do:** `GET /api/posts` and `GET /api/posts/{id}` (DEC-704, DEC-710); `GET /api/photos/mine` says which photos are
  posted.
- **Done when:** the order is by time of posting, also when the dates differ; posts made and deleted between two parts
  are neither repeated nor missing; 10 posts need as many queries as one; a post without photos is never shown; a
  revoked person's posts keep their name; the route test finds the new routes closed without a session.
- **Traces:** FR-705, FR-716, FR-717, NFR-701 · plan §5, DEC-704, DEC-710

### T7-105 — Changing and deleting

- **Files:** Application, Infrastructure, Api, integration tests
- **Do:** `PATCH` and `DELETE /api/posts/{id}` with the Admin's choice for a revoked person; `DELETE /api/photos/{id}`
  with `expected` (plan §5).
- **Done when:** only the author can change a post, and only the author and the Admin can delete it; afterwards the
  originals have the same checksums and others are refused at their addresses; `photos=delete` works for the Admin and a
  revoked author only, and removes rows and files; an out-of-date warning gets 409 and deletes nothing; two people who
  delete the last two photos at the same moment leave no empty post; a revoked person can change nothing.
- **Traces:** FR-707 … FR-709, FR-715, FR-717, NFR-703 · plan §5

## 4. Slice 2 — Home

### T7-201 — Shared parts and the viewer

- **Files:** `src/frontend/src/api/`, `features/photos`, the Vietnamese texts, tests
- **Do:** `PUT`, bodies with lists and refusal codes in `http-client.ts`; the upload reports the ID of each stored photo
  and can leave one out; `features/photos/index.ts`; the viewer (DEC-709), which replaces the dialog of "Ảnh của tôi".
- **Done when:** component tests cover swiping by keys, the counter, zoom, the Back button and the return of focus; the
  earlier tests of "Ảnh của tôi" pass; the viewer is a file of its own that loads when first needed.
- **Traces:** FR-706, NFR-707 · plan §7, DEC-709

### T7-202 — Home and one post

- **Files:** `features/posts`, `app/`, the Vietnamese texts, tests; `features/api-status` is removed
- **Do:** the post cards, loading more, and `/posts/{id}` (plan §7); asking again for posts with photos in progress.
- **Done when:** component tests cover an empty Home, loading, an error with "Thử lại", 1, 2, 5 and 20 photos, the
  states "Đang xử lý" and "Không xử lý được ảnh này", a long caption, the date of another day, and a post that is gone.
  Only posts with photos in progress are asked for again, every 3 seconds, and the asking stops.
- **Traces:** FR-704 … FR-706, FR-719, NFR-702 · plan §7

### T7-203 — Composer

- **Files:** `features/posts`, the Vietnamese texts, tests
- **Do:** new photos and photos from "Ảnh của tôi", caption, date, sending on "Đăng" (DEC-703), and the dialog before
  leaving.
- **Done when:** component tests cover 20 and 21 photos; no request before "Đăng"; one failed photo tried again, and
  left out, with the caption kept; giving up; a lost answer to "Đăng", after which there is one post; a full photo disk;
  and only photos that are neither posted nor failed being offered.
- **Traces:** FR-701 … FR-703, FR-710, NFR-703 · plan §7, DEC-703, DEC-705

### T7-204 — Changing and deleting on the pages

- **Files:** `features/posts`, `features/photos`, the Vietnamese texts, tests
- **Do:** "Sửa" and "Xóa" on a post, "Đã chỉnh sửa", "Đã đăng" in "Ảnh của tôi", deleting a photo from the viewer, and
  the confirmations of plan §7.
- **Done when:** component tests cover each text, the Admin's choice with "Giữ lại ảnh" chosen at first, a warning that
  is out of date, and a deletion that was already done. Buttons appear only when the API allows the action.
- **Traces:** FR-707 … FR-709 · plan §5, §7, DEC-710

### T7-205 — Browser tests of Home

- **Files:** `src/frontend/e2e/`
- **Do:** with a simulated API at 360, 768 and 1280 px, and by keyboard only: post, view, change and delete.
- **Done when:** they pass in CI; captions and names with HTML, script and right-to-left characters show as typed; no
  page shows "Chia sẻ".
- **Traces:** FR-719, NFR-702, NFR-707 · plan §9

### T7-206 — Speed of Home

- **Files:** a script for the test data and one for the measurement, under `tests/`, with a note on how to run them
- **Do:** the data and the measurement of plan §9 for Home, with the production image. Nothing else runs on the computer
  meanwhile; five runs, and the slowest counts.
- **Done when:** the first posts show within 2 seconds, and scrolling through 500 posts has no pause over 200 ms; the
  numbers are in the issue. **If not, stop:** a change to the plan, or to SPEC-005 FR-506 (R-701), is approved before
  this slice ends.
- **Traces:** NFR-701 · plan §9, R-701

## 5. Slice 3 — Timeline

### T7-301 — Timeline in the API

- **Files:** Application, Infrastructure, Api, integration tests
- **Do:** `GET /api/timeline` and `GET /api/timeline/months` (DEC-706).
- **Done when:** tests cover posts of one day, of several years, a post whose date changed, starting at a month, and
  only months with photos being listed.
- **Traces:** FR-711, FR-716 · plan §5, DEC-706

### T7-302 — "Dòng thời gian"

- **Files:** `features/timeline`, `app/`, `nav-items.ts`, the Vietnamese texts, tests
- **Do:** the page of plan §7 with its headings, "Đến tháng…", "Về mới nhất", the viewer with "Xem bài đăng", and the
  menu entry.
- **Done when:** component tests cover the groups, jumping, the address of a month, photos in progress, an empty
  timeline and going to the post and back.
- **Traces:** FR-704, FR-706, FR-711, FR-719 · plan §7, DEC-709

### T7-303 — Browser tests of the timeline

- **Files:** `src/frontend/e2e/`
- **Do:** the browser tests at the three widths and by keyboard. Its speed is measured after the first release (§8).
- **Done when:** the tests pass in CI.
- **Traces:** FR-711, NFR-707 · plan §9

## 6. Slice 4 — Comments and reactions

### T7-401 — Comments in the API

- **Files:** Domain, Application, Infrastructure, Api, unit and integration tests
- **Do:** the comment routes of plan §5, and the number of comments in each post.
- **Done when:** tests cover the order, 1,000 and 1,001 characters, an empty comment, the same request twice, deleting
  by the writer, the Admin, the post's author (refused) and another member (refused), a comment on a post that is being
  deleted, a revoked person, and logs without the text.
- **Traces:** FR-708, FR-712, FR-713, FR-716, FR-717, NFR-702 … NFR-704 · plan §4, §5

### T7-402 — Reactions in the API

- **Files:** Domain, Application, Infrastructure, Api, integration tests
- **Do:** the reaction routes of plan §5, and the numbers and the person's own reaction in each post.
- **Done when:** tests cover all five, changing, removing, a sixth (refused), the same request twice at the same moment,
  several people with the right names, and a revoked person.
- **Traces:** FR-708, FR-714, FR-716, FR-717, NFR-703 · plan §3, §5

### T7-403 — Comments and reactions on the pages

- **Files:** `features/posts`, the Vietnamese texts, tests
- **Do:** plan §7: the comments under a post, writing and deleting them; the five reactions and who chose what.
- **Done when:** component tests cover a lost answer to "Gửi" without a second comment, the counter, deleting, a refused
  reaction that goes back, quick taps where the last one counts, and the names of the reactions for a screen reader.
- **Traces:** FR-712 … FR-714, NFR-702, NFR-703, NFR-707 · plan §7

### T7-404 — Browser tests of comments and reactions

- **Files:** `src/frontend/e2e/`
- **Do:** with a simulated API at the three widths and by keyboard only.
- **Done when:** they pass in CI, also with HTML, script and right-to-left characters in comments. Home, whose cards now
  show more, is measured again after the first release (T7-603).
- **Traces:** FR-712 … FR-714, NFR-702, NFR-707 · plan §9

## 7. Acceptance

### T7-501 — Backup and restore

- **Files:** integration tests
- **Do:** the test of plan §9 with `pg_dump` and `pg_restore` of PostgreSQL 18 into a second database, and a copied
  photo folder.
- **Done when:** every post, link, comment and reaction is the same afterwards, photos open once their renditions are
  made again, and the script tests of the backup pass unchanged.
- **Traces:** FR-718 · plan §8, §9

### T7-502 — Security review

- **Depends on:** Slices 3 and 4
- **Do:** an independent review of the whole change by a reviewer that did not write it: who can open, change and delete
  what, guessing addresses, text shown to others, requests at the same moment, and what reaches the logs.
- **Done when:** every serious finding is fixed, and the rest are recorded with a decision by M.
- **Traces:** FR-702, FR-707 … FR-709, FR-713, FR-715 … FR-717, NFR-702 … NFR-704, NFR-708 · plan §4, §5, §6

### T7-503 — Rehearsal

- **Who:** A prepares, M reviews the pages · **Depends on:** T7-501, T7-502
- **Do:** run the production image on the development computer, in a Compose project of its own. Go through US-701 …
  US-707 with two members, the Admin and a revoked person. Search the logs for every caption, comment and name used.
- **Done when:** everything behaves as specified, the search finds nothing, and M accepts the pages and their Vietnamese
  text.
- **Traces:** FR-701 … FR-719, NFR-704, NFR-705, NFR-707

### T7-504 — Release to the server

- **Who:** M, A checks afterwards without changing anything · **Depends on:** T7-503
- **Do:** release as in the runbook. Make a post from an iPhone and an Android phone with invented photos, comment and
  react from the other one, run the backup, then delete the posts and the photos.
- **Done when:** everything works on both phones, the backup succeeds, and nothing invented is left on the site. No real
  family photo is uploaded.
- **Traces:** FR-701, FR-705, FR-708, FR-709, FR-718, NFR-706, NFR-707 · plan §8

### T7-505 — Verification report

- **Who:** A writes, M confirms AT-726 · **Depends on:** T7-504 · **Files:** `verification.md` (new), register, indexes
- **Done when:** AT-701 … AT-726 each have a result with evidence. AT-720 has the result of T7-206 for Home without
  comments and reactions; the rest of it stays open until T7-603 and is reported as such. AT-726 says whether SPEC-006
  AT-608 has passed. Until it has, the register says that Milestone 5 is complete but real photos must wait.
- **Traces:** AT-701 … AT-726, NFR-705, NFR-706

## 8. Performance, after the first release

Decided by the maintainer on 2026-12-28, so that the first release does not wait for it. NFR-701 stays the goal. Until
T7-603, nobody claims that the timeline meets it, or Home with comments and reactions (plan R-710).

**Known from trial runs, not final** (a busy computer, one to three runs each, `tests/speed`):

- **Opening the timeline** took 2.4 seconds: 41 photos are asked for at once, although 11 are on the screen. In an
  earlier version of the page, holding back those below the screen until the first ones had loaded took 0.8 to 1 second
  off.
- **Scrolling the timeline** past 400 posts had a longest gap of 286 to 317 ms, and photos came 25 seconds after the
  stop, because those that were passed were still loaded. **Fixed before the release:** photos that leave the page
  unfinished are cancelled. Three runs then had a longest gap of 113 to 135 ms, and photos after about 1.2 seconds.
- **The tool causes much of the pauses itself.** The same scroll had gaps of 247 to 427 ms while the browser's DevTools
  watched the network, and 77 to 184 ms without. Limiting the connection uses that same part of DevTools.
- T7-206 used the same tool, so some of the pauses behind DEC-712 may come from it too. This was not checked.

### T7-601 — A tool that does not slow the page

- **Files:** `tests/speed/`
- **Do:** limit the connection to 10 Mbit/s without the DevTools watching the network, for example outside the browser.
- **Done when:** the same scroll with and without the limit shows that the tool adds no pauses, and `measure check`,
  `--delay-photos` and `--block` still show in the numbers.
- **Traces:** NFR-701 · plan §9

### T7-602 — Trial and design of the timeline's speed

- **Do:** three years of scrolling, at 10 Mbit/s and with a fast connection, with loaded photos dropped, the last 600
  kept, and all kept; opening, with the photos below the screen held back.
- **Done when:** the maintainer has approved the numbers and a new decision in the plan. Nothing is built before.
- **Traces:** NFR-701 · plan DEC-709, DEC-711

### T7-603 — Build it and measure

- **Do:** what T7-602 decided, with a test first. Then the final measurement, under the conditions of T7-206: the
  timeline, and Home with comments and reactions on every card.
- **Done when:** on both pages the first photos show within 2 seconds; scrolling through 500 posts and through three
  years has no pause over 200 ms; the slowest of five runs counts. If not, the rule of T7-206 applies.
- **Traces:** NFR-701 · plan §9

## 9. Traceability

| Acceptance test | Tasks that provide the evidence |
|---|---|
| AT-701 | T7-103, T7-203 |
| AT-702 | T7-103, T7-203 |
| AT-703 | T7-203, T7-205 |
| AT-704 | T7-103, T7-202, T7-302 |
| AT-705 | T7-104, T7-202 |
| AT-706 | T7-201, T7-205 |
| AT-707 | T7-105, T7-204 |
| AT-708 | T7-105, T7-204 |
| AT-709 | T7-105, T7-204 |
| AT-710 | T7-103, T7-203 |
| AT-711 | T7-301, T7-302, T7-303 |
| AT-712 | T7-401, T7-403 |
| AT-713 | T7-401, T7-403 |
| AT-714 | T7-402, T7-403 |
| AT-715 | T7-102, T7-105 |
| AT-716 | T7-102, T7-104, T7-301, T7-401, T7-402 |
| AT-717 | T7-104, T7-105, T7-401, T7-402 |
| AT-718 | T7-501 |
| AT-719 | T7-205, T7-302 |
| AT-720 | T7-206, T7-603 |
| AT-721 | T7-205, T7-404 |
| AT-722 | T7-103, T7-203, T7-401, T7-402, T7-403 |
| AT-723 | T7-103, T7-401, T7-503; every slice: secret scan in CI |
| AT-724 | T7-205, T7-303, T7-404, T7-503, T7-504 |
| AT-725 | T7-102, T7-502 |
| AT-726 | T7-505 |

## 10. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-20 | 0.1.0 | First draft from plan v1.0.0: 23 tasks in four slices and acceptance. |
| 2026-12-20 | 1.0.0 | **Approved** by the project maintainer, with no change to the tasks. Issues #148 … #153 created. |
| 2026-12-28 | 1.1.0 | **Decided** by the project maintainer: speed is measured and improved after the first release (§8, T7-601 … T7-603), for the timeline (out of T7-303) and for Home with comments and reactions (out of T7-404). |
| 2026-12-28 | 1.1.1 | **Decided** by the project maintainer: cancelling the photos that leave the timeline unfinished does not wait for T7-602 (§8). |
