# SPEC-007 — Implementation Verification Report

> **Specification:** [`spec.md`](./spec.md) — SPEC-007 v1.0.0, approved  
> **Version:** 1.0.0  
> **Status:** **Approved** by the project maintainer, 2026-12-29 (stated in session). Milestone 5 stays open until
> [#180](https://github.com/developzoneio/family-memories/issues/180) passes  
> **Verified:** 2026-12-29, on the released commit
> [`4f582c1`](https://github.com/developzoneio/family-memories/commit/4f582c1a6d13a01ad1ecb8789bc099fe2e27abdc)  
> **Tasks:** T7-501 to T7-505 (issue [#152](https://github.com/developzoneio/family-memories/issues/152))

This repository is public. All photos, names and texts in the evidence are invented.

## 1. Result

**23 of 26 acceptance tests pass. AT-720 and AT-724 are met in part, and AT-726 is open.** No real family photo may be
uploaded yet (NFR-706). What is left is in Section 6.

| Check | Result |
|---|---|
| CI of the released commit | [Green run](https://github.com/developzoneio/family-memories/actions/runs/52446808413), including *Publish the image* |
| Backend tests (unit and integration) | 595 of 597 passed. 2 are skipped in CI, because only Windows refuses to delete a file that is in use |
| Frontend component tests | 329 of 329 passed |
| Browser tests at 360, 768 and 1280 px | 186 passed, 15 skipped |
| Script tests of the home server | 72 of 72 passed |
| Secret scan | No leaks found |
| Security review (T7-502) | No Critical, High, Medium or Low finding; one Info finding accepted (Section 4) |
| Rehearsal (T7-503) | Passed after two small fixes (Section 4) |
| Release to the server (T7-504) | `4f582c1` on 2026-12-29 ([#179](https://github.com/developzoneio/family-memories/issues/179)). The iPhone steps passed; Android and mobile data are not tested ([#180](https://github.com/developzoneio/family-memories/issues/180)) |

## 2. How it was verified

| Name below | What it is |
|---|---|
| **Tests** | Automatic tests, which run in CI. Backend tests are under `tests/backend/` (`Posts/` and `Photos/`; "unit" marks the unit tests), frontend paths under `src/frontend/`, those without `e2e/` under `src/features/`. Browser tests use a simulated API |
| **Rehearsal** | T7-503, on 2026-12-29: the published image on the development computer, with the Compose file and database role of the server; two members, the Admin and a person who was revoked during the run, at 360 and 1280 px ([result](https://github.com/developzoneio/family-memories/issues/152#issuecomment-8174120702)). It ran on `14f76ca`. On `4f582c1`, only the two fixes and the log search were repeated; between the two, only two frontend components, one text, their tests and documents changed |
| **Release** | T7-504, on the server on 2026-12-29, with one iPhone 15 (iOS 27.3) on Wi-Fi. The phone results are as stated by the maintainer ([result](https://github.com/developzoneio/family-memories/issues/179#issuecomment-8176192354)) |

## 3. Acceptance evidence

| ID | Result | Tests | Other evidence |
|---|---|---|---|
| AT-701 | Pass | `MakePostTests.cs`: `Make_ByAMemberAndTheAdmin_AnswersWithThePost`, `Make_AgainstARule_IsRefusedAndAtItsLimitAccepted`; `posts/Composer.test.tsx`: "makes a post with 20 photos", "cannot post without a photo", "refuses a 21st photo…", "counts near the limit, and refuses a caption that is too long" | Rehearsal. Release: a post from the iPhone |
| AT-702 | Pass | `MakePostTests.cs`: `Make_WithAPhotoThatCannotBePosted_SavesNothing`; `posts/Composer.test.tsx`: "offers only photos that are neither posted nor failed" | Rehearsal |
| AT-703 | Pass | `posts/Composer.test.tsx`: "tries a failed photo again, keeping the caption", "leaves a failed photo out, and posts the rest with the caption", "gives up after asking, and sends nothing" | Rehearsal: one upload interrupted, then tried again, and once left out |
| AT-704 | Pass | `MakePostTests.cs`: `Make_WithPhotosReadyAndStillInWork_SaysWhich`; `Photos/StoredPhotoTests.cs`: `Retry_PhotoOfSomeoneElse_IsNotFound`; `posts/HomePage.test.tsx`: "shows photos in progress and photos that failed", "asks again for those posts only, every 3 seconds, and stops" | Rehearsal, with a damaged picture. Finding F2 is fixed (Section 4) |
| AT-705 | Pass | `ReadPostsTests.cs`: `List_PostsOfSeveralPeople_NewestPostedFirstWhateverTheirDates`, `ListAndFind_Post_HoldsAllItsParts`, `List_PostsMadeAndDeletedBetweenParts_NoneIsRepeatedOrMissing`; `posts/HomePage.test.tsx`: "loads older posts with "Xem thêm bài đăng", each once" | Rehearsal. Release: scrolling Home down and up on the iPhone does not jump (plan R-709) |
| AT-706 | Pass | `e2e/home.spec.ts`: "views a post and its photos by keyboard"; `photos/PhotoViewer.test.tsx`: "moves between photos by arrow keys and stops at the ends" | Release: swiping and zooming on the iPhone. Touch on Android: not tested |
| AT-707 | Pass | `ChangePostTests.cs`: `Change_ByTheAuthor_AnswersWithTheChangedPost`, `Change_BySomeoneElseOrTheAdmin_IsRefusedAndChangesNothing`; `posts/ChangePost.test.tsx`: "says "Đã chỉnh sửa" on a changed post only" | Rehearsal |
| AT-708 | Pass | `DeletePostTests.cs`: `Delete_ByTheAuthorAndByTheAdmin_KeepsThePhotosForTheirUploaderOnly` (with checksums), `Delete_WithPhotosByTheAdminOfARevokedAuthor_RemovesTheirRowsAndFiles`, `Delete_ByTheAdminOfARevokedAuthorByDefault_KeepsThePhotos` | Rehearsal, for both choices of the Admin. Finding F1 is fixed (Section 4) |
| AT-709 | Pass | `Photos/DeletePostedPhotoTests.cs`: `Delete_PostedPhotos_NeedTheRightWarningAndTheLastTakesThePost`, `Delete_PostedPhotoOfSomeoneElse_IsNotFoundForAMemberButWorksForTheAdmin`; `photos/MyPhotosPage.test.tsx`: "says "Đã đăng" on posted photos only" | Rehearsal: the Admin deleted one photo of a post |
| AT-710 | Pass | `PostTests.cs` (unit): `Create_WithoutADate_HasTheDayInVietnam`, `Create_WithADate_AcceptsEveryDayThatHasBegunInVietnam`; `MakePostTests.cs`: `Make_WithoutADate_HasTheDayInVietnam`, `Make_AgainstARule_IsRefusedAndAtItsLimitAccepted` | Rehearsal: tomorrow is refused. Release: an earlier day chosen on the iPhone |
| AT-711 | Pass | `TimelineTests.cs`: `List_PostsOfSeveralYears_NewestDateFirstWhateverTheirPostingOrder`, `Months_PostsOfSeveralYears_NewestFirstEachOnce`; `timeline/TimelinePage.test.tsx`: "groups the photos by month and day of the date of the post, newest first", "offers the years as headings and only the months that have photos"; `e2e/timeline.spec.ts`: "leads from the menu to a month, a photo, its post and back by keyboard" | Rehearsal, with a post dated last year. Release: from a photo to its post on the iPhone |
| AT-712 | Pass | `CommentTests.cs`: `Write_OnThePostsOfOthers_IsShownToEveryoneOldestFirst`, `Write_AgainstARule_IsRefusedAndAtItsLimitAccepted` | Rehearsal |
| AT-713 | Pass | `CommentTests.cs`: `Delete_ByTheWriterAndTheAdmin_IsGoneForEveryone`, `Delete_ByThePostsAuthorOrAnotherMember_IsRefusedAndDeletesNothing` | Rehearsal |
| AT-714 | Pass | `ReactionTests.cs`: `Choose_EachOfTheFive_ReplacesTheOneBeforeAndCanBeRemoved`, `Choose_SomethingElse_IsRefusedAndKeepsTheChoice`, `ChooseAndRemove_BySeveralPeople_ShowsHowManyAndWho` | Rehearsal |
| AT-715 | Pass | `Photos/StoredPhotoTests.cs`: `Get_RenditionOfAPhoto_IsSentToItsUploaderAndOnceItIsPostedToEveryone` | Rehearsal; security review |
| AT-716 | Pass | `Access/ClosedByDefaultTests.cs`: `Send_WithoutSession_IsRefusedByEveryRouteThatIsNotPublic` walks every route the app maps | Rehearsal: 401 at all 28 addresses that need a session |
| AT-717 | Pass, see I1 in Section 4 | `ReadPostsTests.cs`: `List_PostOfARevokedPerson_KeepsTheirNameAndOnlyTheAdminSeesWhy`; `CommentTests.cs`: `Revoke_AWriter_KeepsTheirCommentsAndRefusesTheirRequests`; `ReactionTests.cs`: `Revoke_APersonWhoReacted_KeepsTheirReactionAndRefusesTheirRequests`; `ChangePostTests.cs`: `Change_ByARevokedAuthor_IsRefusedAndChangesNothing` | Rehearsal: the open page of the revoked person was refused |
| AT-718 | Pass | `BackupTests.cs`: `BackupRestoredElsewhere_HasEveryPostCommentAndReactionWithItsPhotos` ([#176](https://github.com/developzoneio/family-memories/pull/176)) | Release: the backup on the server succeeded while the test post existed. It was not restored |
| AT-719 | Pass | `e2e/shell-layout.spec.ts`: "opens the timeline from the navigation…"; `e2e/text-as-typed.spec.ts`: "shows "Chia sẻ" nowhere" | Rehearsal |
| AT-720 | **In part** | — | Home without comments and reactions meets both limits; the rest is not known (Section 5) |
| AT-721 | Pass | `e2e/text-as-typed.spec.ts` (captions, names, comments and who reacted); `CommentTests.cs`: `Write_TextWithCode_ComesBackAsTyped` | Rehearsal: a name, a caption and a comment with HTML and script were shown as typed |
| AT-722 | Pass | `MakePostTests.cs`: `Make_SameRequestAgain_AnswersWithTheFirstPost`, `Make_SameRequestAtTheSameMoment_MakesOnePost`; the same for comments in `CommentTests.cs` and for reactions in `ReactionTests.cs` | — |
| AT-723 | Pass | `MakePostTests.cs`: `Log_OfMakingAndRefusingPosts_HoldsNoCaptionAndNoName`; `CommentTests.cs`: `Log_OfWritingAndRefusingComments_HoldsNoTextAndNoName`; gitleaks in the CI job *Repository checks* | Rehearsal: the logs of the app and the database held no name, caption, comment, link code, session value or password; the control was found |
| AT-724 | **In part** | `e2e/` at the three widths, with keyboard tests for each page | The maintainer accepted the pages and their Vietnamese text on 2026-12-29 and made a post from an iPhone. **A post from an Android phone is not tested** (#180) |
| AT-725 | Pass | `Photos/StoredPhotoTests.cs`: `Get_EveryRouteOfAPostedPhoto_NeverSendsTheOriginal`; `Photos/PhotoRenditionTests.cs`: `Render_RemovesCameraLocationProfileAndComment` | Security review |
| AT-726 | **Open** | — | SPEC-006 AT-608 has not passed: the copy to Google Drive is not set up on the server (#123), and the restore test follows it (#124) |

## 4. Findings of the security review and the rehearsal

A separate AI agent, which did not write the change, reviewed `14f76ca` by reading the code and tests. The maintainer
asked for a quick review: no penetration test, no load test and no dependency audit
([result](https://github.com/developzoneio/family-memories/issues/152#issuecomment-8172492723)).

| ID | Found in | Finding | Decision |
|---|---|---|---|
| I1 | Review, Info | A session is checked once, when a request starts. A write that is already being sent when the Admin revokes its author is still saved (FR-717). The Admin can delete it. No test covers this | **Accepted** by the maintainer on 2026-12-29 |
| F1 | Rehearsal | When the Admin chose to delete the photos of a revoked person too, the warning still said that they go back to "Ảnh của tôi" (FR-708) | **Fixed** ([#178](https://github.com/developzoneio/family-memories/pull/178)), tried again on `4f582c1` |
| F2 | Rehearsal | "+15" covered "Đang xử lý", and the "Thử lại" button of a failed photo (FR-704) | **Fixed** (#178), tried again on `4f582c1` |

## 5. Speed (AT-720)

Measured under the conditions of plan §9 in T7-206, on `fd43cec`
([result](https://github.com/developzoneio/family-memories/issues/149#issuecomment-8061881276)). The slowest run counts.

| Page | First photos, limit 2,000 ms | Longest pause while scrolling, limit 200 ms |
|---|---|---|
| Home, before comments and reactions were added | 1,837 ms (10 runs) | 108 ms (5 runs) |
| Home, as released | Not measured | Not measured |
| Timeline | Not met in trial runs: 2.4 seconds | 113 to 135 ms in three trial runs over 400 posts; three years not measured |

The trial runs are not final: the computer was busy, and the tool causes some of the pauses itself (`tasks.md` §8). The
maintainer decided on 2026-12-28 that this work follows the first release (plan R-710, T7-601 to T7-603). Until then,
nobody claims that the released pages meet NFR-701.

## 6. What is left

| Left | Needed for | Where |
|---|---|---|
| The copy to Google Drive, set up on the server and restored once as a test; the family is told about it | **Any real family photo** (AT-726, NFR-706) | [#123](https://github.com/developzoneio/family-memories/issues/123), [#124](https://github.com/developzoneio/family-memories/issues/124) |
| Photo posts on an Android phone, and on a phone with Wi-Fi off | AT-724, T7-504 | [#180](https://github.com/developzoneio/family-memories/issues/180) |
| Speed of the timeline, and of Home with comments and reactions | AT-720 | T7-601 to T7-603, after the first release |

The maintainer decided on 2026-12-29 that T7-504, issue #152 and Milestone 5 stay open until #180 passes. They do not
wait for the speed work.

## 7. Observations

None of these blocks acceptance.

1. **The family sees the Admin's sign-in name** as the author of the Admin's posts and comments.
2. **The site has no photos.** After the release test, all photos were deleted on purpose, and the backup was run once
   with `-AllPhotosDeleted`, as the maintainer confirmed.
3. **Known fault, not fixed:** at 200 % text on a phone, the close button of the menu covers the name of the site
   ([#174](https://github.com/developzoneio/family-memories/issues/174)).

## 8. Requirement coverage

| Requirement | Evidence |
|---|---|
| FR-701 … FR-707 | AT-701 … AT-707, in the same order |
| FR-708 | AT-708 |
| FR-709 … FR-714 | AT-709 … AT-714, in the same order |
| FR-715 | AT-708, AT-715 |
| FR-716 … FR-719 | AT-716 … AT-719, in the same order |
| NFR-701 | AT-720, in part (Section 5) |
| NFR-702 | AT-721 |
| NFR-703 | AT-722 |
| NFR-704, NFR-705 | AT-723 |
| NFR-706 | AT-726, open (Section 6) |
| NFR-707 | AT-724, in part (Section 6) |
| NFR-708 | AT-725 |

## 9. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-29 | 0.1.0 | Draft: 23 of 26 acceptance tests pass on the released version (issue #152). |
| 2026-12-29 | 1.0.0 | **Approved** by the project maintainer. AT-720 and AT-724 stay met in part and AT-726 open; Milestone 5 waits for #180. |
