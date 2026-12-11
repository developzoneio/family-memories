# SPEC-004 — Implementation Tasks

> **Milestone:** 3 — Authentication and family membership  
> **Source:** [plan.md](plan.md) v1.0.0 and [spec.md](spec.md) v1.0.0  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-11 (stated in session, tracking issue #79); Gate C exit  
> **Version:** 1.0.0  
> **Last updated:** 2026-12-11

## 1. How to use this document

This file defines the tasks; their status is the checklist of each slice issue. The
rules of [SPEC-001 tasks](../001-project-foundation/tasks.md) §1 apply (size, test first, one pull request per slice,
change control), with these differences:

1. **IDs** are `T4-<slice><nn>`.
2. **Who** is **A** (the assistant, in this repository) unless **M** (the maintainer) is named.
3. **Test first:** every backend task starts with a test that fails for the expected reason.
4. **Evidence** goes in the issue as a short result. Names, usernames, passwords and codes in tests are invented.
5. Until Slice 3 is merged, the site itself stays open as it is today. It holds no data.

## 2. Slice overview

| Slice | Tasks | Depends on |
|---|---|---|
| 1 — Sessions and personal links (#74) | T4-101 … T4-105 | — |
| 2 — Admin (#75) | T4-201 … T4-203 | Slice 1 |
| 3 — Pages (#76) | T4-301 … T4-305 | Slice 2 |
| 4 — Release (#77) | T4-401 … T4-403 | Slice 3; T4-403 also needs the home server (#66) |
| Acceptance (#78) | T4-501 … T4-502 | Slices 1 … 4 |

## 3. Slice 1 — Sessions and personal links

### T4-101 — Codes, members and sessions

- **Files:** Domain and Application; new `FamilyMemories.UnitTests`, added to the solution
- **Do:** the rules, without database or HTTP: create a random code and its hash; the states of a person; when a session
  expires (90 days, or 7 for the Admin); revoking and replacing a link.
- **Done when:** `scripts/verify.sh backend` passes with unit tests for each rule, including the code's 128 bits.
- **Traces:** FR-405, FR-406, FR-407, FR-410, FR-416, NFR-401, NFR-402 · plan §3

### T4-102 — Tables

- **Files:** Infrastructure, one migration, integration tests
- **Do:** the tables of plan §3, with the rule that allows one Admin.
- **Done when:** the tests prove that a second Admin and a duplicate code are refused by the database, and that a role
  with the production rights can use the tables but not change them.
- **Traces:** FR-401, NFR-402 · plan §3, DEC-406

### T4-103 — Closed by default

- **Files:** Api, integration tests
- **Do:** read the session cookie on each request; require a session on every route unless it is marked open; record the
  last use at most every five minutes.
- **Done when:** a test that lists every API route finds that only the public ones answer without a session; health and
  the frontend files still answer; a revoked or expired session is refused on its next request.
- **Traces:** FR-404, FR-406, FR-410, FR-412, FR-416 · plan §4

### T4-104 — Enter, who am I, sign out

- **Files:** Api, Application, integration tests
- **Do:** `POST /api/access/enter`, `GET /api/access/me`, `POST /api/access/sign-out`.
- **Done when:** one code works on two devices; unknown, replaced and revoked codes get identical answers; signing out
  ends that device only; the cookie has the properties of plan §4.
- **Traces:** FR-409, FR-410, FR-413, NFR-405 · plan §4

### T4-105 — Protection

- **Files:** Api, integration tests
- **Do:** the custom header of DEC-403, the limits of DEC-404, and the response headers of plan §4.
- **Done when:** a change without the header is refused; the 11th attempt in a minute is refused and works again later;
  two addresses do not affect each other; a full run's captured log holds no code; every answer has the headers.
- **Traces:** NFR-403, NFR-404, NFR-405, NFR-406 · plan §4

## 4. Slice 2 — Admin

### T4-201 — `set-admin` command

- **Files:** Api, Application, integration tests
- **Do:** plan §5: ask for the username, and twice for the hidden password. The program then stops without starting the
  site.
- **Done when:** the first run creates the Admin; a second replaces both values and ends the Admin's sessions; fewer than
  12 characters or two different passwords change nothing; nothing secret is printed or logged.
- **Traces:** FR-401, NFR-402, NFR-403, NFR-410

### T4-202 — Admin sign-in

- **Files:** Api, Application, integration tests
- **Do:** `POST /api/admin/sign-in`, with its limits.
- **Done when:** a wrong username and a wrong password get identical answers, and both check a password hash; the limits
  apply, and the right password works again afterwards.
- **Traces:** FR-413, FR-415, NFR-404

### T4-203 — People

- **Files:** Api, Application, integration tests
- **Do:** the five `/api/admin/people` routes of plan §4.
- **Done when:** the tests cover adding, renaming, replacing a link, revoking and giving access back, with the effect on
  that person's devices and on nobody else's; a member is refused by every one of them; the Admin cannot be changed by
  them; a code appears only in the answer that creates it.
- **Traces:** FR-402 to FR-407, FR-414

## 5. Slice 3 — Pages

### T4-301 — Who is signed in

- **Files:** `src/frontend`: API module, session feature, routes
- **Do:** add the libraries of plan §6. Ask the API who is signed in, and show the app only then. Any refusal for lack of
  a session returns to the entry page. A network failure is not mistaken for being signed out.
- **Done when:** `scripts/verify.sh frontend` passes with component tests for signed out, member, Admin and no connection.
- **Traces:** FR-410, FR-412, FR-414

### T4-302 — Entry page

- **Do:** the "ask for a link" message, or the button when the address holds a code. After the tap, the code leaves the
  address bar and the browser's history. The app shows the person's name and a sign-out button.
- **Done when:** component tests show that opening a link alone calls nothing, that the tap enters, and that a refused
  code shows the same message in every case.
- **Traces:** FR-408, FR-410, FR-411, FR-413

### T4-303 — Admin sign-in page

- **Do:** `/admin` with username and password, usable by a password manager.
- **Done when:** component tests cover success, refusal and too many attempts; `/admin` leads a member to `/`.
- **Traces:** FR-414, FR-415, FR-416

### T4-304 — Management page

- **Do:** plan §6: the list, adding, renaming, copying a new link, replacing, revoking and giving access back. The menu
  entry **Thành viên** opens it, for the Admin only.
- **Done when:** component tests cover each action, its confirmation, and the copy button.
- **Traces:** FR-402 to FR-407, FR-414

### T4-305 — Browser tests

- **Do:** with a simulated API, test the pages at 360, 768 and 1280 px and by keyboard. Update the existing tests, which
  expect an open site.
- **Done when:** `scripts/verify.sh` passes.
- **Traces:** NFR-407

## 6. Slice 4 — Release

### T4-401 — Server script and runbook

- **Files:** `infra/home-server/set-admin.ps1`, the runbook
- **Do:** the script of plan §5; runbook steps for creating the Admin, for a forgotten password, and for closing old
  access after a restore (plan §8).
- **Done when:** the maintainer approves the runbook change.
- **Traces:** FR-401, NFR-410

### T4-402 — Rehearsal on the development computer

- **Who:** A prepares, M reviews the pages · **Depends on:** T4-401
- **Do:** run the production image as in SPEC-003 Slice 2, with invented people. Enter from two browsers, revoke, replace
  and restore a backup. Search the logs and the database for codes and the password.
- **Done when:** everything behaves as specified, neither search finds anything, and the maintainer accepts the pages and
  their Vietnamese text.
- **Traces:** FR-401 to FR-416, NFR-402, NFR-403, NFR-407

### T4-403 — Release to the server

- **Who:** M, A diagnoses · **Depends on:** T4-402 and the home server (#66)
- **Do:** release, create the Admin, add one person, and enter on a phone with the link sent through Zalo.
- **Done when:** the phone enters and is refused after being revoked; opening the link in the message without tapping
  leaves the person in the state "never entered".
- **Traces:** FR-401, FR-406, FR-408

## 7. Acceptance

### T4-501 — Security review

- **Depends on:** T4-402
- **Do:** an independent review of the whole change by a reviewer that did not write it, looking for ways in.
- **Done when:** every serious finding is fixed, and the rest are recorded with a decision.
- **Traces:** FR-412, FR-414, NFR-401 to NFR-405, NFR-408

### T4-502 — Verification report

- **Depends on:** T4-403, T4-501 · **Files:** `verification.md` (new), register, indexes
- **Done when:** AT-401 … AT-414 each have a result with evidence, and the register shows Milestone 3 complete.
- **Traces:** AT-401 … AT-414, NFR-409

## 8. Traceability

| Acceptance test | Tasks that provide the evidence |
|---|---|
| AT-401 | T4-201, T4-402 |
| AT-402 | T4-203, T4-304, T4-402 |
| AT-403 | T4-302, T4-403 |
| AT-404 | T4-101, T4-103, T4-104 |
| AT-405 | T4-203 |
| AT-406 | T4-103, T4-203, T4-403 |
| AT-407 | T4-103 |
| AT-408 | T4-104, T4-105, T4-202 |
| AT-409 | T4-203, T4-301, T4-303 |
| AT-410 | T4-101, T4-105, T4-402 |
| AT-411 | T4-104, T4-105 |
| AT-412 | T4-305, T4-402 |
| AT-413 | Every slice: secret scan in CI |
| AT-414 | T4-101, T4-103, T4-201, T4-202, T4-303 |

## 9. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-11 | 0.1.0 | First draft from plan v1.0.0: 18 tasks in four slices and acceptance. |
| 2026-12-11 | 1.0.0 | **Approved** by the project maintainer. Issues created. |
