# SPEC-007 — Photo Posts and Timeline

> **Project:** Family Memories  
> **Milestone:** 5 — Photo posts and timeline, with comments and reactions  
> **Status:** **Approved** — 2026-12-20, project maintainer (stated in session; issue #144)  
> **Version:** 1.0.0  
> **Created:** 2026-12-20  
> **Specification owner:** Project maintainer  
> **Decision basis:** maintainer decisions in session, 2026-12-20 (§2)

## 1. Intent

Let family members show their photos to the whole family. **A person posts photos with a few words; everyone in the
family sees them, reacts and comments,** and can later find them again by date.

Until now, each person sees only their own uploads (SPEC-005). This milestone makes Family Memories something the family
shares.

This specification defines observable outcomes. Technology and design details belong in `plan.md`.

## 2. Context

**Decided by the maintainer on 2026-12-20:**

- **A post has 1 to 20 photos and an optional caption.** There are no posts with text only.
- **Deleting a post keeps its photos.** They return to the uploader's page "Ảnh của tôi", and the family no longer sees
  them. The comments and reactions are gone. The Admin can delete any post.
- **A post has a date,** which is the day it was posted unless its author chooses another one, for example for photos of
  last year's Tết. Home is ordered by the time of posting, and the timeline by this date.
- **Reactions are a small set of emoji,** and each person chooses one per post.

**Proposed in the draft, and accepted by the maintainer with the approval on 2026-12-20:**

| Topic | Decision |
|---|---|
| Visibility | A post is visible to everyone with access. A photo that has not been posted is visible to its uploader only, not to the Admin either |
| Choosing photos | New photos, or photos from "Ảnh của tôi". A photo is in at most one post |
| Editing a post | Its author changes the caption and the date, and the post shows "Đã chỉnh sửa". Photos cannot be added later |
| Limits | Caption 2,000 characters, comment 1,000 characters |
| Comments | Text only, no editing and no replies to a comment. A person deletes their own comments, the Admin any comment |
| Reactions | ❤️ 👍 😂 😮 😢 |
| "Chia sẻ" in the mockup | Not built, because content never leaves the family |
| Posts of a revoked person | When the Admin deletes one, they are asked whether to delete its photos for good as well. Keeping them is the default |
| Old photos in the timeline | A way to jump to a year and month |

**Confirmed earlier, and unchanged:** content is visible to the family only, with no public links (PRV-01, PRV-05); a
removed person's content stays under their name (FAM-07); tagging people, and reading the date or place from a photo, are
out of scope (OUT-05, OUT-06); Home is the family feed, and "Dòng thời gian" a separate page that browses photos by date
(Frontend Design NAV-03).

**What changes for existing photos.** Today, a person with access who knows the address of a photo can open its smaller
copies, although no page shows it to them (SPEC-005 plan §5). With posts, "not shown to the family" must be a promise, so
FR-715 closes this.

Milestone 2 is not accepted yet (#67, #68), and real photos wait for the restore test from Google Drive (SPEC-006). This
specification can be built and tested on the development computer with invented photos; only its release needs the server.

## 3. User stories (prioritized)

### US-701 — Post photos (P1)

As a family member, I want to post photos with a few words, so the whole family can see them.

1. **Given** photos on my phone or computer, **when** I choose up to 20, write a caption if I want to and press "Đăng",
   **then** one post with all of them appears on Home.
2. **Given** photos already in "Ảnh của tôi", **when** I choose some that are not posted yet, **then** I can post them
   without sending them again.
3. **Given** one photo could not be sent, **when** I try it again or leave it out, **then** I can still post, and nothing
   that I wrote is lost.

### US-702 — See what the family posted (P1)

As a family member, I want to open Home and see the newest posts.

1. **Given** posts by several people, **when** I open Home, **then** I see them, newest first, each with its author, time,
   caption, photos, reactions and number of comments.
2. **Given** a post with several photos, **when** I open one, **then** I see it at full screen and can move to the others.
3. **Given** many posts, **when** I scroll down, **then** older ones keep appearing.

### US-703 — Change or delete my post (P1)

As a family member, I want to correct a post, or take it back.

1. **Given** a post of mine, **when** I change its caption or date, **then** everyone sees the new version, marked
   "Đã chỉnh sửa".
2. **Given** a post of mine, **when** I delete it and confirm, **then** the family no longer sees it, and its photos are
   still in my "Ảnh của tôi".

### US-704 — Find photos by date (P1)

As a family member, I want to browse the family's photos by date, so I can find an occasion again.

1. **Given** posts with different dates, **when** I open "Dòng thời gian", **then** I see their photos grouped by month and
   day, newest first.
2. **Given** photos of last year's Tết posted today with their real date, **when** I browse, **then** they are at last
   year's Tết, not at today.
3. **Given** a photo in the timeline, **when** I open it, **then** I see it at full screen and can go to its post.
4. **Given** several years of photos, **when** I choose a year and month, **then** I am there without scrolling through
   everything newer.

### US-705 — Comment (P2)

As a family member, I want to write something under a post.

1. **Given** a post, **when** I write a comment and send it, **then** everyone sees it under the post with my name.
2. **Given** a comment of mine, **when** I delete it and confirm, **then** it is gone.

### US-706 — React (P2)

As a family member, I want to show what I feel with one tap.

1. **Given** a post, **when** I choose an emoji, **then** it counts as my reaction; choosing another one replaces it, and
   choosing the same one again removes it.
2. **Given** reactions on a post, **when** I open them, **then** I see who chose what.

### US-707 — Keep the place in order (P2)

As the Admin, I want to remove a post, a photo or a comment that should not be there.

1. **Given** anyone's post, photo in a post or comment, **when** I delete it and confirm, **then** nobody sees it any more.

## 4. Functional requirements

| ID | Requirement | Story |
|---|---|---|
| FR-701 | Every person with access, members and the Admin, MUST be able to make a post of 1 to 20 of their own photos, with an optional caption of up to 2,000 characters. A post without a photo MUST be refused. | US-701 |
| FR-702 | The photos of a post MUST be new uploads or photos from the person's "Ảnh của tôi" that are in no other post. A photo MUST be in at most one post. Another person's photo, and a photo that could not be processed, MUST be refused. | US-701 |
| FR-703 | A post MUST appear only when every one of its photos is stored. If a photo fails to send, the person MUST be able to try it again or leave it out, keeping the caption and the other photos. If they give up, the photos already stored MUST stay in "Ảnh của tôi", not posted. | US-701 |
| FR-704 | A photo of a post whose smaller copies are not ready MUST show "Đang xử lý", and then the photo without a reload. If they cannot be made, it MUST show "Không xử lý được ảnh này", and its uploader MUST be able to try again or delete it. | US-701, US-702 |
| FR-705 | Home MUST show a way to make a post and the posts of the whole family, newest first by the time of posting, each with its author, time, caption, photos, reactions and number of comments. Older posts MUST load while scrolling. | US-702 |
| FR-706 | Opening a photo of a post MUST show it at full screen, with a way to move through the photos of that post. | US-702 |
| FR-707 | The author of a post, and nobody else, MUST be able to change its caption and date. A changed post MUST show "Đã chỉnh sửa". | US-703 |
| FR-708 | The author and the Admin MUST be able to delete a post after confirming. Its comments and reactions MUST be deleted for good. Its photos MUST stay stored and unchanged, return to their uploader's "Ảnh của tôi" as not posted, and no longer be visible to anyone else. The confirmation MUST say this. When the Admin deletes a post of a person whose access was revoked, the Admin MUST also be asked whether to delete its photos for good; unless they choose that, the photos MUST be kept. | US-703, US-707 |
| FR-709 | Deleting a posted photo for good MUST be possible for its uploader and for the Admin, and MUST first warn that it also disappears from the post. When it is the last photo of the post, the warning MUST say that the post goes too, and the post MUST be deleted with it. "Ảnh của tôi" MUST show which photos are posted. | US-703, US-707 |
| FR-710 | A post MUST have a date, by default the day of posting in Vietnam. Its author MUST be able to choose an earlier day. A day in the future MUST be refused. | US-703, US-704 |
| FR-711 | "Dòng thời gian" MUST show the photos of all posts, grouped by month and day of the post's date, newest first, and load older ones while scrolling. Opening a photo MUST show it at full screen with a way to go to its post. There MUST be a way to jump to a year and month that has photos. | US-704 |
| FR-712 | Every person with access MUST be able to comment on any post, with text of up to 1,000 characters. Comments MUST show the author and time, oldest first. | US-705 |
| FR-713 | A person MUST be able to delete their own comment, and the Admin any comment, after confirming. Deleting is permanent. | US-705, US-707 |
| FR-714 | Every person with access MUST be able to react to any post with one of ❤️ 👍 😂 😮 😢. A person MUST have at most one reaction per post, and be able to change or remove it. Everyone MUST see how many there are of each, and who chose what. | US-706 |
| FR-715 | Posts, with their photos, comments and reactions, MUST be visible to every person with access. A photo that is not posted MUST be served to its uploader only: anyone else, the Admin included, MUST be refused, even with its address, as if it did not exist. | US-702, US-703 |
| FR-716 | Without access, every address of this milestone and every photo address MUST be refused. | US-702 |
| FR-717 | The posts, comments and reactions of a person whose access was revoked MUST stay, under their name. That person MUST NOT be able to add, change or delete anything. | US-702 |
| FR-718 | The existing backup and restore MUST bring back posts, comments and reactions together with their photos. | US-702 |
| FR-719 | "Dòng thời gian" MUST be enabled in the navigation. "Chia sẻ" and the other parts of the mockup that this milestone does not build MUST NOT be shown, or be disabled and labelled "Sắp ra mắt". | US-702, US-704 |

## 5. Nonfunctional and security requirements

| ID | Requirement |
|---|---|
| NFR-701 | **Quick with three years of photos:** with 50 people, 5,000 posts and 30,000 photos, the first posts of Home and the first photos of the timeline show within 2 seconds on a phone with a 10 Mbit/s connection, and scrolling through either page stays smooth. |
| NFR-702 | **Text is only text:** a name, caption or comment is always shown as it was typed and is never run as code or read as formatting. |
| NFR-703 | **Once is once:** pressing a button twice, or a repeated request after a dropped connection, does not make a second post, comment or reaction. |
| NFR-704 | **Logs hold IDs only:** no caption, comment or name. |
| NFR-705 | **No real family data** in Git, tests, CI logs, issues or screenshots. Photos, names and texts in tests are invented. |
| NFR-706 | **No real family photos on the server** until the backup in Google Drive was restored once as a test (SPEC-005 NFR-506, SPEC-006 AT-608). |
| NFR-707 | The pages are in Vietnamese, and usable by keyboard and at 360, 768 and 1280 px, with text an older relative can follow. A reaction has a name in words for people who use a screen reader. |
| NFR-708 | **The family sees the smaller copies only,** which hold no location or camera data (SPEC-005 FR-507). Originals are not served. |

## 6. Accepted risk

**Deleting a post, comment or reaction is permanent.** It may stay in older backups until they expire, as deleted photos
do (SPEC-005 §6).

**A photo that someone has already seen may stay in the cache of their browser** after the post is deleted (SPEC-005 plan
R-510), and nothing stops a family member from taking a screenshot.

**The date of a post is what its author says.** It is not checked against the photo.

**The Admin can delete what others write** but cannot change it. The family trusts the Admin, who also runs the server.

## 7. Boundary and non-goals

**Included:** making, changing and deleting posts; Home as the family feed; the timeline by date; viewing photos at full
screen; comments; reactions; deleting by the Admin; and who may see a photo that is not posted.

**Excluded:** albums and "Thêm vào album" (Milestone 6); downloading originals (Milestone 7); importing existing photos
(MIL-10); notifications, and search and filter (MIL-08). Also excluded: posts without photos, video, sharing outside the
family or "Chia sẻ", "Đã lưu", "Thùng rác", "Ảnh gần đây" as a section of its own, "Hoạt động gần đây", profile pictures,
tagging people, replies to a comment, editing a comment, reactions to a comment or to one photo, showing a post to only
some of the family, drafts kept on the server, and pages that update by themselves when someone else posts.

## 8. Acceptance tests

| Test ID | Evidence required | Covers |
|---|---|---|
| AT-701 | A member and the Admin each post 1 and 20 photos, with and without a caption. Refused by the page and by the server: no photo, 21 photos, a caption of 2,001 characters | FR-701 |
| AT-702 | A post is made from photos of "Ảnh của tôi" without sending them again. Refused: a photo already posted, another person's photo, and one that could not be processed | FR-702 |
| AT-703 | One of several uploads is interrupted: no post appears yet; after trying it again, and after leaving it out, the post appears with the caption kept. After giving up, the stored photos are in "Ảnh của tôi", not posted | FR-703 |
| AT-704 | A photo in a post shows "Đang xử lý" and then the photo without a reload; one that cannot be processed shows the failure, and only its uploader can try again | FR-704 |
| AT-705 | Home shows posts of several people by time of posting, also when their dates differ, with all parts of FR-705; older posts load while scrolling, each once | FR-705 |
| AT-706 | A photo of a post opens at full screen and moves through that post's photos, by touch and by keyboard | FR-706 |
| AT-707 | The author changes caption and date, and the post shows "Đã chỉnh sửa"; another member and the Admin are refused | FR-707 |
| AT-708 | After the author, and after the Admin, deletes a post: its comments and reactions are gone, the originals have the same checksums, the photos are in the uploader's "Ảnh của tôi", and everyone else is refused at their addresses. For a post of a revoked person, the Admin is asked about the photos: by default they are kept, and when chosen, their files and rows are gone | FR-708, FR-715 |
| AT-709 | Deleting a posted photo warns first and removes it from the post; deleting the last one also deletes the post. "Ảnh của tôi" marks posted photos. Another member is refused | FR-709 |
| AT-710 | A new post has today's date in Vietnam, also between midnight and 07:00 there; an earlier date is accepted, and tomorrow is refused | FR-710 |
| AT-711 | The timeline groups photos by month and day of the post's date; a post dated last year is at that day; a photo opens and leads to its post; choosing a year and month goes there, and only those with photos are offered | FR-711 |
| AT-712 | Members comment on each other's posts; a comment of 1,001 characters and an empty one are refused; the order is oldest first | FR-712 |
| AT-713 | A person deletes their own comment, and the Admin anyone's; another member is refused, also the author of the post | FR-713 |
| AT-714 | Each of the five reactions can be chosen, changed and removed; a sixth is refused; the counts and names are right with several people | FR-714 |
| AT-715 | A photo that is not posted is refused for another member and for the Admin at every address of it, and served to its uploader; after posting, everyone with access can open it | FR-715 |
| AT-716 | Every address of this milestone and every photo address is refused without access, checked automatically for each route | FR-716 |
| AT-717 | After revoking a person, their posts, comments and reactions stay under their name, and their requests are refused | FR-717 |
| AT-718 | A backup restored into a separate place has every post, comment and reaction, with its photos. Run on the development computer | FR-718 |
| AT-719 | The navigation opens "Dòng thời gian"; no page shows "Chia sẻ", and what is not built is absent or labelled | FR-719 |
| AT-720 | With the data of NFR-701 and a connection limited to 10 Mbit/s, both pages meet the time, and scrolling is measured | NFR-701 |
| AT-721 | Captions, comments and names that contain HTML, script and formatting characters are shown as typed, and nothing runs | NFR-702 |
| AT-722 | Each action is sent twice, at the same time and one after the other: one post, one comment, one reaction | NFR-703 |
| AT-723 | Logs of a full run hold no caption, comment or name; the secret scan passes, and the test data is invented | NFR-704, NFR-705 |
| AT-724 | Browser tests pass at 360, 768 and 1280 px, including by keyboard; the maintainer makes a post from an iPhone and an Android phone and reviews the Vietnamese text | NFR-707 |
| AT-725 | No address of this milestone returns an original, and the served copies hold no location or camera data | NFR-708 |
| AT-726 | Before real use, the maintainer confirms that SPEC-006 AT-608 has passed | NFR-706 |

## 9. Open questions

| ID | Question | Owner |
|---|---|---|
| OQ-701 | **Resolved 2026-12-20:** 1 to 20 photos and an optional caption. Original question: what does a post contain (Product Requirements CAP-03, Frontend Design CNF-06)? | Maintainer |
| OQ-702 | **Resolved 2026-12-20:** they return to "Ảnh của tôi". Original question: what happens to the photos when a post is deleted? | Maintainer |
| OQ-703 | **Resolved 2026-12-20:** the day of posting, unless the author chooses another. Original question: which date does the timeline use (CAP-04)? | Maintainer |
| OQ-704 | **Resolved 2026-12-20:** a small set of emoji. Original question: one "like" or several reactions (CAP-12)? | Maintainer |
| OQ-705 | **Resolved 2026-12-20:** yes, all of them. Original question: are the proposals of §2 right, in particular no editing of comments, the limits and the five emoji? | Maintainer |
| OQ-706 | **Resolved 2026-12-20:** yes, for revoked people only, and the photos are kept by default (FR-708). Original question: when the Admin deletes a post of a **revoked** person, its photos return to a page that nobody can open, and still use space. Should the Admin then be asked whether to delete the photos for good as well? | Maintainer |
| OQ-707 | **Resolved 2026-12-20:** yes (FR-711). Original question: with years of photos, scrolling back is slow. Should the timeline also have a way to jump to a year and month? | Maintainer |
| OQ-708 | **Resolved 2026-12-20:** no (FR-715). The Admin can still delete any photo (SPEC-005 FR-512), and controls the server's files. Original question: may the Admin open photos that others have not posted? | Maintainer |
| OQ-709 | **Resolved 2026-12-20** by the approved plan: lists continue after the last post shown (DEC-704), and each new post and comment carries a request ID (DEC-705). Original question: how are Home and the timeline loaded in parts, also when someone posts meanwhile, and how is a repeated request recognised (NFR-703)? | Plan |

## 10. Dependencies

- SPEC-004 and SPEC-005 implemented and verified (done; SPEC-005 AT-517 waits for real use).
- OQ-701 to OQ-709 answered (done).
- The home server (SPEC-003, #67, #68), for release only.
- The backup in Google Drive, restored once (SPEC-006 AT-608), before real family photos.

## 11. Change control

Approved on 2026-12-20. Approval authorizes `plan.md` and `tasks.md`, but no code yet. A change to a requirement needs a new
version and the maintainer's approval. Updated with the approval: Product Requirements (PRV-01, CAP-03, CAP-04, CAP-11,
CAP-12), Technical Design (MIL-05), Frontend Design (CNF-01, CNF-05, CNF-06, OQ-F05, OQ-F08) and the SPEC-005 plan §5.

| Date | Version | Change |
|---|---|---|
| 2026-12-20 | 0.1.0 | First draft, from the maintainer's decisions of 2026-12-20 (issue #144). |
| 2026-12-20 | 1.0.0 | **Approved.** OQ-705 to OQ-708 resolved as recommended: the Admin is asked about the photos when deleting a post of a revoked person (FR-708, AT-708), the timeline can jump to a year and month (US-704, FR-711, AT-711), and the Admin cannot open photos that others have not posted (FR-715, AT-715). |
| 2026-12-20 | 1.0.0 | Administrative: OQ-709 marked resolved by the approved plan. No requirement or version change. |
