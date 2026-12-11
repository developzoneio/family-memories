# SPEC-004 — Family Access

> **Project:** Family Memories  
> **Milestone:** 3 — Authentication and family membership  
> **Status:** **Approved** — 2026-12-11, project maintainer (stated in session)  
> **Version:** 1.0.0  
> **Created:** 2026-12-11  
> **Specification owner:** Project maintainer  
> **Decision basis:** maintainer decisions in session, 2026-12-11 (§2)

## 1. Intent

Let only the people the maintainer chooses into Family Memories. Family members have nothing to remember: **each person
gets a personal link, and the maintainer can take access away at any time.**

This specification defines observable outcomes. Technology and design details belong in `plan.md`.

## 2. Context

Decided by the maintainer on 2026-12-11:

- Each person receives **their own link containing a secret code**. Family members have no password and register no account.
- A **management page** lets the maintainer stop a person's access.
- There is **one Admin** only: the maintainer, who signs in on **a separate page with a username and a password**.

This changes earlier decisions, which are updated when this specification is approved:

| Earlier decision | Becomes |
|---|---|
| Invite links that expire (Product Requirements FAM-03 to FAM-05, CAP-09) | Personal links that work until they are revoked or replaced |
| At least one Admin, possibly several (USR-05, USR-07) | Exactly one Admin |
| ASP.NET Core Identity (Backend Design AUT-01) | Reconsidered in the plan: only one account, the Admin's, has a password |

Unchanged: one family per deployment (FAM-01), no sharing outside the family (PRV-05), and a removed person's future
content stays (FAM-07).

Milestone 2 is not finished: the home server is not set up yet. This specification can be built and tested on the
development computer; only its release needs the server.

## 3. User stories (prioritized)

### US-401 — Enter with a personal link (P1)

As a family member, I want to tap the link I was sent, so I get in without remembering anything.

1. **Given** my link, **when** I open it and confirm, **then** I am in, and the app shows my name.
2. **Given** I entered before on this device, **when** I open the site's plain address, **then** I am still in.
3. **Given** no link, or one that no longer works, **when** I open the site, **then** I see only a message telling me
   to ask for a link.

### US-402 — Give access (P1)

As the Admin, I want to create a link for a person and send it through any channel, such as Zalo.

1. **Given** the management page, **when** I add a person's name, **then** I get their link, ready to copy.
2. **Given** a person who lost their link or device, **when** I create a new link for them, **then** the old link and
   every device that used it stop working.

### US-403 — Take access away (P1)

As the Admin, I want to revoke a person's access at once.

1. **Given** a person using the app, **when** I revoke their access, **then** their next action is refused and their
   link no longer works.
2. **Given** a person I revoked by mistake, **when** I give access back, **then** they get a new link and are the same
   person in the app.

### US-404 — Be the Admin (P1)

As the maintainer, I want to sign in as the Admin with a username and password, and to recover them using only my server.

1. **Given** a new installation, **when** I run a command on the server and choose a username and password, **then** I can
   sign in on the Admin page with them.
2. **Given** I forgot the password, **when** I run the command again, **then** the new one works and the old one does not.
3. **Given** a wrong username or password, **when** I try to sign in, **then** I am refused without learning which was wrong.

## 4. Functional requirements

| ID | Requirement | Story |
|---|---|---|
| FR-401 | A command on the server MUST set the Admin's username and password. Running it again MUST replace them and sign the Admin out everywhere. There MUST be no other way to become Admin. | US-404 |
| FR-402 | The Admin MUST be able to add a person by name, and to correct the name later. | US-402 |
| FR-403 | Adding a person MUST create their personal link, shown once with a copy button. | US-402 |
| FR-404 | The management page MUST list every person with their state (never entered, active, revoked) and when they last used the app. | US-402, US-403 |
| FR-405 | The Admin MUST be able to create a new link for a person. The old link and all their signed-in devices MUST stop working. | US-402 |
| FR-406 | The Admin MUST be able to revoke a person's access. It MUST take effect on that person's next request. | US-403 |
| FR-407 | Giving access back MUST create a new link for the same person. | US-403 |
| FR-408 | Opening a link MUST ask for one tap before entering, so that the preview made by a messaging app does not count as entering. | US-401 |
| FR-409 | A link MUST work on several devices until it is replaced or revoked. | US-401 |
| FR-410 | A device MUST stay signed in for 90 days after its last use. A person MUST be able to sign out. | US-401 |
| FR-411 | After entering, the code MUST disappear from the address bar. | US-401 |
| FR-412 | Without access, only the entry page, the Admin sign-in page and the health routes MUST be reachable; the API MUST refuse everything else. | US-401 |
| FR-413 | An unknown, replaced or revoked link MUST all give the same message. | US-401 |
| FR-414 | A person who is not the Admin MUST NOT see the management page, and the API MUST refuse them its actions. A personal link MUST NOT give Admin rights. | US-403 |
| FR-415 | The Admin MUST sign in on a separate page with a username and a password. A refusal MUST NOT say which was wrong. | US-404 |
| FR-416 | The Admin MUST be able to sign out, and MUST be signed out 7 days after the last use. | US-404 |

## 5. Nonfunctional and security requirements

| ID | Requirement |
|---|---|
| NFR-401 | **Codes cannot be guessed:** at least 128 random bits, about 22 characters. A short code like `abc123` could be found by trying. |
| NFR-402 | **Codes and the password are not recoverable:** only one-way hashes are stored, so a stolen database or backup gives nobody access. |
| NFR-403 | **Codes and passwords are never logged** by the application, and are not passed to other sites. |
| NFR-404 | **Repeated wrong codes or passwords are slowed down,** without locking out the family or the Admin for good. |
| NFR-405 | **The signed-in state is protected** from scripts in the page, from unencrypted connections, and from other sites acting on the person's behalf. |
| NFR-406 | Search engines MUST be told not to list the site. |
| NFR-407 | The pages are in Vietnamese, and usable by keyboard and at 360, 768 and 1280 px, with text an older relative can follow. |
| NFR-408 | No real name, link or code in Git, tests, issues or CI logs. |
| NFR-409 | **No real family photos yet** (SEC-01): real use starts in Milestone 4. |
| NFR-410 | **The Admin password** has at least 12 characters. It is typed hidden, and is never part of a command, a file or a log. |

## 6. Accepted risk

**Whoever holds a link can enter as that person,** including anyone it is forwarded to. The maintainer accepts this in
exchange for simplicity. The responses are the list with last use (FR-404), revoking at once (FR-406), and one link per
person, so that revoking one affects nobody else.

The Admin page is open to the internet and protected by one password, without a second step. A long password (NFR-410)
and slowing down wrong attempts (NFR-404) are the response.

## 7. Boundary and non-goals

**Included:** personal links, the entry page, the Admin sign-in page, the management page, the Admin command, and protection of every route.

**Excluded:** passwords for family members, email, one-time codes sent by SMS, two-step sign-in, self-registration, several Admins,
permissions per person, deleting a person, and everything about photos (Milestone 4 onward).

## 8. Acceptance tests

| Test ID | Evidence required | Covers |
|---|---|---|
| AT-401 | On a new database, the command creates the Admin and they can sign in; a second run replaces the password, and the first password and its devices stop working | FR-401 |
| AT-402 | The Admin adds a person, copies the link, corrects the name, and sees the state and last use change | FR-402, FR-403, FR-404 |
| AT-403 | Fetching a link without tapping, as a messaging app does, signs nobody in; after the tap, the name is shown and the address bar has no code | FR-408, FR-411 |
| AT-404 | One link works on two devices; a returning device is still in; after 90 unused days (simulated) it is not; signing out works | FR-409, FR-410 |
| AT-405 | A new link stops the old link and both devices | FR-405 |
| AT-406 | A revoked person's next request is refused; another person is unaffected; giving access back keeps the same person | FR-406, FR-407 |
| AT-407 | Without access, every API route except the health routes, the entry action and the Admin sign-in is refused, checked automatically for each route | FR-412 |
| AT-408 | Unknown, replaced and revoked links give identical answers; repeated wrong codes and passwords are slowed down, and the right one works again afterwards | FR-413, NFR-404 |
| AT-409 | A member cannot open the management page, and each of its API actions refuses them | FR-414 |
| AT-410 | Code length is checked by a test; the database holds no code and no password; logs of a full run hold neither; nothing is sent to other sites | NFR-401, NFR-402, NFR-403 |
| AT-411 | Tests show that the session cookie and cross-site requests are protected, and that search engines are told not to list the site | NFR-405, NFR-406 |
| AT-412 | Browser tests pass at 360, 768 and 1280 px, including by keyboard; the maintainer reviews the Vietnamese text | NFR-407 |
| AT-413 | The secret scan passes, and tests use invented names | NFR-408, NFR-409 |
| AT-414 | The Admin signs in and out on the separate page; a wrong username and a wrong password give the same answer; after 7 unused days (simulated) the Admin is out; a password under 12 characters is refused | FR-415, FR-416, NFR-410 |

## 9. Open questions

| ID | Question | Owner |
|---|---|---|
| OQ-401 | **Resolved 2026-12-11: yes.** Original question: may one link be used several times and on several devices? | Maintainer |
| OQ-402 | **Resolved 2026-12-11: 90 days after its last use.** Original question: how long does a family member's device stay signed in? | Maintainer |
| OQ-403 | **Resolved 2026-12-11: no.** The Admin signs in on a separate page with a username and password. Original question: does the Admin also enter with a link? | Maintainer |
| OQ-404 | Can family members only view, or also post photos? Today's requirement is that they post (USR-04). It does not affect this specification. | Milestone 4 |
| OQ-405 | **Resolved 2026-12-11:** `<custom-domain>/#<code>` (plan §2). Original question: the exact shape of the link. | Plan |

## 10. Dependencies

- SPEC-001 implemented and verified (done).
- OQ-401 to OQ-403 answered (done).
- The home server (SPEC-003), for release only.

## 11. Change control

Approved on 2026-12-11. Approval authorizes `plan.md` and `tasks.md`, but no code yet. A change to a requirement needs a
new version and the maintainer's approval.

| Date | Version | Change |
|---|---|---|
| 2026-12-11 | 0.1.0 | First draft. |
| 2026-12-11 | 1.0.0 | **Approved,** with one change: the Admin signs in with a username and password instead of a link (FR-401, FR-415, FR-416, NFR-410, AT-401, AT-414). |
