# SPEC-007 — Technical Plan: Photo Posts and Timeline

> **Milestone:** 5 — Photo posts and timeline, with comments and reactions  
> **Source of truth:** [spec.md](spec.md) — SPEC-007 v1.0.0, approved 2026-12-20  
> **Status:** **Approved v1.4.4** — project maintainer, 2026-12-29 (stated in session)  
> **Version:** 1.4.4  
> **Last updated:** 2026-12-29

## 1. How it works

```text
Browser                                          API                                PostgreSQL
Composer: caption, date, up to 20 photos
  "Đăng" ── new photos, 2 at a time ─────────> POST /api/photos (SPEC-005) ─────>  photos
         ── when all of them are stored ─────> POST /api/posts ─────────────────>  posts, post_photos
Home      <── 10 posts at a time, newest first ── GET /api/posts
Timeline  <── 20 posts at a time, by their date ─ GET /api/timeline
Photos    <── renditions, if posted or my own ─── GET /api/photos/{id}/small, /large
Comments and reactions ──────────────────────> /api/posts/{id}/…  ─────────────>  comments, reactions
```

A post is a small row that points to photos which are already stored. Making or deleting a post never touches a photo
file, with one exception: the Admin's choice in §5 for a revoked person.

## 2. Plan decisions

Proposed in the draft, and decided by the maintainer with the approval on 2026-12-20.

| ID | Decision | Why, and what was not chosen |
|---|---|---|
| DEC-701 | **A table of its own, `post_photos`, links posts and photos,** with the photo as its key. | A photo can then be in one post only, whatever the code does (FR-702). Deleting a post deletes the links and never a photo (FR-708). The `photos` table does not change, so neither do the backup script that reads it and the worker. A `post_id` column on `photos` was not chosen: the worker keeps the row of a photo locked while it renders, so posting right after an upload would wait for it. |
| DEC-702 | **The worker locks a photo with `FOR NO KEY UPDATE` while it renders,** instead of `FOR UPDATE`. | A new link to a photo has to lock the photo's row briefly, and `FOR UPDATE` would block that until the rendering ends. The weaker lock still keeps out a second worker, and still makes a deletion wait, as SPEC-005 needs. |
| DEC-703 | **New photos are sent when the person presses "Đăng",** with the upload of SPEC-005. The post is made when all of them are stored. | Nothing leaves the phone before the person decides, and a photo taken out of the composer is never stored. Sending as soon as photos are chosen would feel faster, but would leave unwanted photos in "Ảnh của tôi". |
| DEC-704 | **Lists continue after the last post shown** (its time and ID), and not at "page 3". | A new or deleted post does not move the others, so none appears twice or is skipped, and the thousandth post loads as fast as the tenth. Resolves the first part of OQ-709. |
| DEC-705 | **The page gives each new post and comment a random request ID.** The database accepts each ID once per person, and a repeated request gets the first result. | It also holds when both requests arrive at the same moment. Comparing texts or times would refuse someone who really writes the same comment twice. Resolves the second part of OQ-709. |
| DEC-706 | **The timeline loads whole posts,** ordered by their date. Jumping to a month starts the list there. | The same method as Home. 5,000 posts are a small table, and the list of months is counted from it each time. |
| DEC-707 | **Renditions stay in the browser's cache for a year,** as in SPEC-005, also with FR-715. | Pages with many photos stay fast. The server refuses a photo as soon as its post is deleted, but someone who has already seen it may keep it in their browser; the specification accepts that (§6). Asking the server before each display would close this, at the cost of one request per photo every time. |
| DEC-708 | **Vietnam time is a fixed UTC+7** in the code. | Vietnam has no summer time. It needs no time zone data in the image. |
| DEC-709 | **Photo viewer: yet-another-react-lightbox 3. Long timeline: TanStack Virtual 3** (Frontend Design FTC-20, FTC-21). The viewer also replaces the plain dialog of "Ảnh của tôi" (SPEC-005 DEC-510). | Chosen in November for this milestone. One viewer for the whole site. |
| DEC-710 | **The API says what the person may do** with each post and comment (`canEdit`, `canDelete`). | The rules stay in one place, the server, which checks them again with every request. |
| DEC-711 | **Home shows its first post first.** The photos of the other posts wait until those of the first have loaded, for 3 seconds at most. Scripts and styles are sent compressed. A card is rendered again only when its post changes. | Measured in T7-206: 24 photos shared the connection, and each new part of the list rendered every card again. Answers under `/api` are never compressed, because their size could give away what is in them. |
| DEC-712 | **Only the posts near the screen are in the page,** within two screens above and below. Every other loaded post keeps an empty place of the same height. A post that was tapped or focused stays, and so do the loaded photos, in memory, until Home is left. | Measured in T7-206: with 500 posts in the page, 4 of 10 runs still had a pause over 200 ms. X has described a similar list. The places stay in the normal list, so the browser's scrolling, the Back button and the keyboard work as before, and no library is needed. Throwing away hundreds of photos at once was itself a pause of 200 ms. |

## 3. Data

One migration adds four tables and changes nothing existing.

**`posts`**

| Column | Notes |
|---|---|
| `id` | UUID version 7 |
| `author_id` | `members.id`; deleting a member is refused while they have posts |
| `request_id` | From the page (DEC-705); unique together with `author_id` |
| `created_at` | The time of posting; orders Home |
| `post_date` | A date without a time; orders the timeline (FR-710) |
| `caption` | Empty, or 1 to 2,000 characters |
| `edited_at` | Empty until the caption or date really changes (FR-707) |

**`post_photos`**

| Column | Notes |
|---|---|
| `photo_id` | Primary key, `photos.id`. Deleting the photo deletes the link |
| `post_id` | `posts.id`. Deleting the post deletes the link |
| `position` | The order in which the photos were chosen; unique within a post |

**`comments`**: `id`, `post_id` (deleted with the post), `author_id`, `request_id` (unique with `author_id`),
`created_at`, `text` (1 to 1,000 characters).

**`reactions`**: `post_id` (deleted with the post) and `member_id` together are the primary key, so a person has at most
one reaction per post (FR-714); `kind` is `heart`, `like`, `laugh`, `wow` or `sad`; `created_at`.

Indexes: `posts (created_at, id)` for Home, `posts (post_date, id)` for the timeline, `comments (post_id, created_at,
id)`. Names are read from `members` when shown, so a rename shows everywhere, and a revoked person's name stays
(FR-717).

## 4. Rules

- **Text:** line breaks become `\n`, spaces at both ends are removed, and the NUL character, which PostgreSQL cannot
  store, is removed. Length is counted as JavaScript and .NET both count it, so the page and the server agree; most
  emoji count as two. A caption with nothing left is no caption; a comment with nothing left is refused.
- **Date:** if the page sends none, the server uses the day in Vietnam at the moment of posting. A date after that day
  is refused. The page sends a date only if the person chose one.
- **Who may open a rendition (FR-715):** its uploader, or anyone with access if the photo is in a post. Everyone else,
  the Admin included, gets the same 404 as for a photo that does not exist.

## 5. API

Every route requires a session, and a change requires the `X-Family-Memories` header, as before. The test that lists
every route therefore covers these too (FR-716). The body of a request may hold at most 64 KiB, except for uploads.

| Route | Who | Does |
|---|---|---|
| `POST /api/posts` | Signed in | Makes a post: `requestId`, `photoIds`, `caption`, `date`. Answers 201 with the post |
| `GET /api/posts?after=` | Signed in | 10 posts, newest first, and where the next ones start |
| `GET /api/posts/{id}` | Signed in | One post |
| `PATCH /api/posts/{id}` | Author | Changes `caption` and `date` |
| `DELETE /api/posts/{id}?photos=keep\|delete` | Author or Admin | Deletes the post. `delete` is for the Admin and a revoked author only |
| `GET /api/timeline?month=&after=` | Signed in | 20 posts by date, newest first, starting with the given month |
| `GET /api/timeline/months` | Signed in | The years and months that have photos |
| `GET`, `POST /api/posts/{id}/comments` | Signed in | All comments, oldest first; adds one (`requestId`, `text`) |
| `DELETE /api/comments/{id}` | Writer or Admin | Deletes a comment |
| `GET /api/posts/{id}/reactions` | Signed in | Who chose what, in the order of the five, then oldest first |
| `PUT`, `DELETE /api/posts/{id}/reaction` | Signed in | Sets (`kind`) or removes the person's own reaction. Answers with the post |
| `DELETE /api/photos/{id}?expected=` | Uploader or Admin | As in SPEC-005, now also for posted photos (below) |

`GET /api/photos/mine` also says whether each photo is in a post, and how many photos that post has.

**A post in an answer** holds its ID, the author's name, the times and the date, the caption, whether it was edited, its
photos in order (ID, state, width, height), the number of comments, the number of each reaction and the person's own,
and what the person may do. For the Admin, it also says whether the author is revoked. The posts of one page are read
with a fixed number of queries, not one per post.

**Making a post,** in one transaction:

1. Save the post. If the person has already used this request ID, answer with the post that exists. A second request at
   the same moment waits here for the first.
2. Check that each photo exists, belongs to the person, and is not `Failed`. `Processing` is allowed (FR-704).
3. Save the links. If one of the photos is already in a post, or has just been deleted, nothing is saved.

A request ID that comes again with other content gets 409, so that nobody believes a changed caption was saved.

**Deleting a post** locks it and deletes it; its links, comments and reactions go with it. With `photos=delete`, the
server checks in the same transaction that the person is the Admin and that the author is revoked, and deletes the rows
of the photos as well; the files follow, as in SPEC-005. If the author has access again by then, it answers 409 and
deletes nothing.

**Deleting a photo:** the page sends what its warning said: `unposted`, `posted` or `last`. If that is no longer true,
for example because another photo of the post was deleted meanwhile, the server answers 409 and deletes nothing, and the
page asks again with the right warning (FR-709). Without the value, `unposted` is assumed. The post is locked first, so
two people who delete the last two photos at the same moment never leave an empty post.

**Writing a comment:** a request ID that comes again gets the first comment, and 409 if its text or its post is another
one.

**Reactions:** the page sends the reaction that should be there, not "switch it", so a repeated request changes nothing.
A changed reaction keeps the time of the first choice.

**Lists of comments and reactions** come inside an object, so that the place where they continue can be added later
(R-705).

**Locks:** a comment and a reaction lock the post first, against its deletion, and then the person, against a repeated
request. Deleting a post locks in the same order. The other way round, an author who comments while the Admin deletes
the post ends in a deadlock.

**Refusals** are Problem Details with a `code` that the page translates:

| Status | Codes |
|---|---|
| 400 | `post_photos_invalid` (none, more than 20, or one twice), `caption_too_long`, `date_in_future`, `comment_empty`, `comment_too_long`, `reaction_unknown` |
| 403 | Changing a post, or deleting a post or comment, that the person can see but may not change |
| 404 | `post_not_found`, `comment_not_found`, and every photo that the person may not open |
| 409 | `photos_unavailable`, `request_reused`, `photo_changed` (the warning is out of date), `author_has_access` |

A deletion that gets 404 counts as done on the page: the repeated request found nothing left.

**Logs** name the IDs of posts, comments, photos and people only. Entity Framework's logging of values stays off.

## 6. Photos and the worker

- `PhotoService.OpenRenditionAsync` gets the person, and applies the rule of §4. The answers keep their caching
  (DEC-707). A refusal is never cached, so a photo that is posted later opens at once.
- The transaction in which the worker renders uses `FOR NO KEY UPDATE` (DEC-702). Nothing else about rendering changes.
- A photo that fails after it was posted stays in its post and shows "Không xử lý được ảnh này". Its uploader can try
  again there or in "Ảnh của tôi"; the uploader and the Admin can delete it.

## 7. Frontend

| Address | Shows |
|---|---|
| `/` | Home: the composer and the posts |
| `/timeline`, `/timeline?month=2025-02` | "Dòng thời gian" |
| `/posts/{id}` | One post with its comments; the target of "Xem bài đăng" in the timeline |
| `/my-photos` | As today, and "Đã đăng" on posted photos |

- **New folders:** `features/posts` and `features/timeline`. `features/photos` gets an `index.ts` for what they share:
  the upload, the list of own photos and the viewer.
- **Composer:** "Thêm ảnh" for new photos, "Chọn từ Ảnh của tôi" for photos that are not posted and have not failed, the
  caption with a counter near its limit, and the date under "Đổi ngày". Chosen photos show a preview; a browser that
  cannot show HEIC shows the name of the file. "Đăng" sends the photos and then makes the post. A photo that fails
  offers "Thử lại" and "Bỏ ảnh này"; once the rest is stored, the post is made. Leaving asks first, with the dialog of
  SPEC-005, while there is something to lose.
- **If the answer to "Đăng" is lost,** "Thử lại" sends the same request ID. On `request_reused` the page says that the
  post was already made, and shows it.
- **Post card:** author, time ("Hôm qua lúc 20:14"), the post's date if it is another day, caption, up to five photos
  with "+15" on the last, reactions, and "Bình luận (4)", which opens the comments under the post. The menu "…" has
  "Sửa" and "Xóa" if the API allows them. A long caption is cut after six lines with "Xem thêm".
- **Which rendition:** a photo that fills the width of the card offers all three, with their real widths and the width at
  which it is shown, and the browser chooses: on a phone the middle one (SPEC-005 DEC-513). Smaller tiles use the small
  one, and the viewer the large one. Photos below the screen load when they come near.
- **Which photos first:** when Home is opened, only the first post loads its photos. The others show grey tiles that
  can be opened already, until those photos have loaded or failed, or 3 seconds have passed (DEC-711). Going back to
  loaded posts holds nothing back.
- **Loading more:** when the end comes near, and with a button "Xem thêm" for the keyboard and after an error. Home
  starts with the newest posts when it is opened from the menu. Going back from a post keeps the loaded posts and the
  place. A person's own new post appears at the top at once; posts of others appear when Home is opened again.
- **Many posts:** only those within two screens are in the page; the others keep their place, with the height they had or
  an estimate from their photos and caption (DEC-712).
- **Photos still being processed:** the page asks for those posts again every 3 seconds, not for the whole list.
- **Timeline:** headings "Tháng 2, 2025" and "Thứ Hai, 10 tháng 2", and square tiles. "Đến tháng…" offers the years and
  months with photos; "Về mới nhất" goes back. Only the rows near the screen exist in the page (TanStack Virtual).
  - **The viewer** moves through all ready photos of the day that was opened, across its posts, and never into another
    day. Closing it returns the focus to the photo that was opened.
  - **"Đến tháng…"** opens a dialog with each year as a heading and its months, only those with photos, as large buttons.
  - **"Đến tháng…" and "Về mới nhất"** sit in a bar that stays at the top while the page scrolls. On a phone and a
    tablet, where the header also stays, the bar sits below it, and neither covers the control that has the focus.
  - **A photo that failed** shows "Không xử lý được ảnh này" as a link to its post, for everyone. The tile has no "Thử
    lại" or "Xóa"; those are on the post.
- **Viewer:** swipe, arrow keys, zoom, "3 / 12", and the photo before and after are loaded ahead. In the timeline it has
  "Xem bài đăng". The Back button of the phone closes it. Focus returns to the photo. It is loaded when first needed.
- **Reactions:** one tap on "Bày tỏ cảm xúc" opens the five, as buttons with names: "Yêu thích", "Thích", "Haha", "Ngạc
  nhiên", "Buồn". The choice shows at once, and goes back if the server refuses it. Taps on one post are sent one after
  the other, so the last one counts.
  - **The five** open as a row in the card, not as a menu over it. The chosen one again removes the reaction. The numbers
    lie below, as a button that opens a dialog with who chose what.
  - **An answer about the post from before a choice** is dropped, or it would bring the old numbers back. After a choice
    that could not be saved, the post is loaded again: a lost answer may have been saved.
- **Comments:** at the address of a post they are open from the start, on Home they open with the button. After one is
  sent or deleted, they load once more, so those that others wrote meanwhile appear too; otherwise they do not reload by
  themselves.
  - **If the answer to "Gửi" is lost,** the text stays, and "Gửi" sends the same request ID. On `request_reused`, because
    the text was changed in between, the page shows the comments with the one that did arrive, keeps the new text, and
    the next "Gửi" is a new comment.
  - **A text that was not sent** stays when the comments are closed and opened again. Leaving the page does not ask about
    it.
- **Confirmations**

  | Action | Text |
  |---|---|
  | Delete a post | "Xóa bài đăng này? Cả nhà sẽ không còn thấy bài đăng. Ảnh trở về "Ảnh của tôi" của người đăng. Bình luận và cảm xúc bị xóa hẳn." |
  | The same, by the Admin for a revoked person | Also a choice: "Giữ lại ảnh" (chosen) or "Xóa hẳn cả ảnh". With the second, the text is "Cả nhà sẽ không còn thấy bài đăng. Bài đăng, ảnh, bình luận và cảm xúc bị xóa hẳn, và không lấy lại được." |
  | Delete a posted photo | "Ảnh này đang nằm trong một bài đăng. Xóa hẳn thì ảnh cũng biến mất khỏi bài đăng, và không lấy lại được." |
  | Delete the last photo of a post | "Đây là ảnh cuối cùng của bài đăng. Xóa hẳn thì bài đăng, bình luận và cảm xúc cũng bị xóa, và không lấy lại được." |
  | Delete a comment | "Xóa bình luận này? Không lấy lại được." |

- **Text** is always put on the page as text, never as HTML, and links are not made clickable (NFR-702).
- **Navigation:** "Dòng thời gian" is enabled with its page. "Album" stays "Sắp ra mắt". Nothing shows "Chia sẻ". Home
  no longer shows the status of the API; the page for a missing connection stays (Frontend Design SHL-05).
- `src/api/http-client.ts` gets `PUT`, bodies with lists, and the `code` of every refusal, which only uploads read
  today.

## 8. Server, backup and release

- **Nothing changes in the server's scripts or Compose file.** The backup dumps the whole database, so the new tables
  are in it, and the restore brings them back together with the photos (FR-718). The application's database role gets
  its rights on new tables by default (`10-application-role.sh`).
- **After a restore,** photos in posts show "Đang xử lý" until their renditions are made again, as in SPEC-005.
- **Every slice can be released,** because a page appears in the menu only once it works. With the first release, nobody
  can open photos of others that are not posted.
- **Rolling back** to a version before Milestone 5 keeps the tables, unused. That version does not know FR-715: any
  signed-in person who knows the address of a photo could open it again. It could also delete the last photo of a post,
  so posts without photos are never shown.
- **Real family photos** still wait for SPEC-006 AT-608 (NFR-706).

## 9. Tests

**The home server's computer is never used for these tests,** except for the phone test, which follows a release. All
photos, names and texts are invented.

- **Backend unit tests:** text rules, with emoji, Vietnamese letters and NUL; the date in Vietnam at 16:59 and 17:00
  UTC.
- **Backend integration tests** against PostgreSQL: each route and refusal of §5 for the author, another member, the
  Admin and a revoked person (AT-701, AT-702, AT-704, AT-707 … AT-717). Also:
  - a post is made while the worker renders one of its photos, and does not wait for it; the same test fails with `FOR
    UPDATE` (DEC-702). A deletion still waits, and leaves no file behind;
  - the same request twice, at the same moment and one after the other (AT-722);
  - two people delete the last two photos of a post at the same moment; a post is deleted while someone comments;
  - posts are made and deleted between two parts of a list: none is repeated or missing (AT-705);
  - a photo is refused to another member and the Admin, posted, served, and refused again after its post is deleted
    (AT-708, AT-715); no route returns an original (AT-725);
  - a list of 10 posts takes the same number of queries as a list of one;
  - logs of a full run are searched for the captions, comments and names used (AT-723).
- **Backup and restore (AT-718):** `pg_dump` and `pg_restore` with PostgreSQL 18 into a second, empty database, with the
  photo folder copied. Every post, link, comment and reaction is compared.
- **Frontend:** component tests with MSW, and browser tests at 360, 768 and 1280 px with a simulated API (AT-701,
  AT-703, AT-704, AT-706, AT-709, AT-711, AT-719, AT-724), also by keyboard only. Captions, comments and names with
  HTML, script and right-to-left characters show as typed (AT-721).
- **Speed (AT-720):** the production image on the development computer, in a Compose project of its own, with 50 people,
  5,000 posts and 30,000 photos made by a test script that is not in the image. Chromium is limited to 10 Mbit/s and a
  four times slower processor. Measured from opening the address, with an empty cache, to the first posts with their
  visible photos. Scrolling through 500 posts and through three years of the timeline is recorded: no pause over 200 ms,
  and no empty place on the screen (DEC-712). The timeline, and Home with comments and reactions, are measured after the
  first release (tasks §8).
- **On a phone (AT-724):** after the release, the maintainer makes a post from an iPhone and an Android phone, with
  invented photos, and deletes it.

## 10. Traceability

| Requirement | Design | Evidence |
|---|---|---|
| FR-701, FR-702 | DEC-701, §3, §4, §5 | AT-701, AT-702 |
| FR-703 | DEC-703, §7 | AT-703 |
| FR-704 | §5, §6, §7 | AT-704 |
| FR-705 | DEC-704, §5, §7 | AT-705 |
| FR-706 | DEC-709, §7 | AT-706 |
| FR-707 | DEC-710, §5, §7 | AT-707 |
| FR-708 | DEC-701, §5, §7 | AT-708 |
| FR-709 | §5, §7 | AT-709 |
| FR-710 | DEC-708, §4 | AT-710 |
| FR-711 | DEC-706, §5, §7 | AT-711 |
| FR-712, FR-713 | §3, §5, §7 | AT-712, AT-713 |
| FR-714 | §3, §5, §7 | AT-714 |
| FR-715 | DEC-707, §4, §6 | AT-708, AT-715 |
| FR-716 | §5 | AT-716 |
| FR-717 | §3 | AT-717 |
| FR-718 | §8 | AT-718 |
| FR-719 | §7 | AT-719 |
| NFR-701 | DEC-704, DEC-706, DEC-709, DEC-711, DEC-712, §7 | AT-720 |
| NFR-702 | §4, §7 | AT-721 |
| NFR-703 | DEC-705, §5 | AT-722 |
| NFR-704, NFR-705 | §5, §9 | AT-723 |
| NFR-706 | §8 | AT-726 |
| NFR-707 | §7 | AT-724 |
| NFR-708 | §5, §6 | AT-725 |

## 11. Risks

| ID | Risk | Response |
|---|---|---|
| R-701 | Home is slower than 2 seconds because the large rendition (2048 px) is heavy | Measured in the slice that builds Home, not only at the end. If it fails, a middle size is proposed as a change to SPEC-005 FR-506. It failed, and the middle size came with v1.2.0 |
| R-702 | The weaker lock lets something through that `FOR UPDATE` stopped | The existing worker tests and the new ones of §9 run against real PostgreSQL |
| R-703 | Someone who saw a photo keeps it in their browser after the post is deleted | Accepted in the specification (§6, DEC-707) |
| R-704 | The answer to an upload is lost, and "Thử lại" stores the same photo twice | Accepted: the post uses one of them; the other stays in "Ảnh của tôi", not posted, and can be deleted |
| R-705 | A post with hundreds of comments loads them all at once | Accepted for one family. `GET …/comments` can continue after a comment later, in the same way as DEC-704 |
| R-706 | Changing the date of a post while someone scrolls the timeline shows it twice or not at all | The page shows each post once; a reload shows the right place |
| R-707 | The Admin deletes many photos of a revoked person, and the next backup stops because so many copies would move (SPEC-005 §8) | Intended. The message of the backup says what to do |
| R-708 | With DEC-712, "find in page" of the browser and a screen reader reach only the posts near the screen | Accepted: it comes with the method. The others come as the page moves, by keyboard too |
| R-709 | Safari may not hold the place when a post above is higher than estimated | The height is known after the post was shown once, and the estimate is close otherwise (a browser test allows 60 px). The phone test of AT-724 includes scrolling up |
| R-710 | The first release has a timeline, and a Home with comments and reactions, whose speed is not known to meet NFR-701 with three years of photos | Accepted by the maintainer on 2026-12-28. A new site has few photos. T7-601 … T7-603 follow the release |

## 12. Change control

Approved on 2026-12-20. Approval authorizes `tasks.md`, but no code yet. Updated with the approval: SPEC-007 OQ-709
(resolved); SPEC-005 plan §5, §6 and DEC-510; Frontend Design FTC-20, FTC-21, LAY-08, NAV-06, SHL-04 and SHL-05.

| Date | Version | Change |
|---|---|---|
| 2026-12-20 | 0.1.0 | First draft. |
| 2026-12-20 | 1.0.0 | **Approved** by the project maintainer, with no change to the decisions. |
| 2026-12-24 | 1.1.0 | **Approved** by the project maintainer (T7-206, #149): DEC-711, because Home missed NFR-701. |
| 2026-12-24 | 1.2.0 | **Approved** by the project maintainer (T7-206, #149): a photo that fills the card also offers the middle rendition (§7, R-701; SPEC-005 v1.2.0), because DEC-711 alone did not meet NFR-701 every time. |
| 2026-12-25 | 1.3.0 | **Approved** by the project maintainer (T7-206, #149): DEC-712, R-708 and R-709, because scrolling Home missed NFR-701 in 4 of 10 runs. |
| 2026-12-25 | 1.4.0 | **Approved** by the project maintainer (T7-302, #150): four choices for the timeline page (§7): the viewer goes through the photos of one day, "Đến tháng…" is a dialog, the two buttons stay in a bar at the top, and a failed photo links to its post. |
| 2026-12-28 | 1.4.1 | **Decided** by the project maintainer: the speed of the timeline, and of Home with comments and reactions, follows the first release (§9, R-710; tasks v1.1.0). |
| 2026-12-28 | 1.4.2 | **Approved** by the project maintainer (T7-401 and T7-402, #151): what §5 left open for comments and reactions: their answers, a repeated request with other content, the time of a changed reaction, and the order of the locks. |
| 2026-12-28 | 1.4.3 | **Approved** by the project maintainer (T7-403 and T7-404, #151): what §7 left open for comments and reactions on the pages: where they open, an unsent text, when comments load again, and quick taps. |
| 2026-12-29 | 1.4.4 | **Approved** by the project maintainer (T7-503, #152): when the Admin chooses to delete the photos of a revoked person as well, the confirmation says so (§7). |
