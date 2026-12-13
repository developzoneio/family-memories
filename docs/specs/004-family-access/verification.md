# SPEC-004 — Implementation Verification Report

> **Specification:** [`spec.md`](./spec.md) — SPEC-004 v1.0.0, approved  
> **Version:** 1.0.0  
> **Status:** Evidence complete; accepted when the maintainer merges the pull request of issue #78  
> **Verified:** 2026-12-13, on `main` at commit
> [`6d0d069`](https://github.com/developzoneio/family-memories/commit/6d0d069) plus the security fixes of Section 3  
> **Tasks:** T4-501, T4-502 (issue [#78](https://github.com/developzoneio/family-memories/issues/78))

## 1. Result

**All fourteen acceptance tests pass. No approved exception is needed.** The security review found no Critical, High
or Medium issue. Three Low or Info findings were fixed, and the rest are recorded with a decision (Section 3).

| Check | Result |
|---|---|
| CI on `main` before the fixes | [Green run](https://github.com/developzoneio/family-memories/actions/runs/49090392789) at `6d0d069` |
| Backend tests (unit and integration) | 104 of 104 passed in that run |
| Frontend component tests | 90 of 90 passed |
| Browser tests | 66 passed, 3 skipped by design (tests that apply to one size class only) |
| Secret scan | No leaks found |
| CI with the fixes of Section 3 | [Green run](https://github.com/developzoneio/family-memories/actions/runs/49092487358) (PR [#89](https://github.com/developzoneio/family-memories/pull/89)): backend 111 of 111, frontend 90 of 90, browser 66 passed and 3 skipped, no leaks |
| Release to the server (T4-403) | Done by the maintainer; see [#77](https://github.com/developzoneio/family-memories/issues/77) |

## 2. Acceptance evidence

Backend tests are under `tests/backend/`, frontend paths under `src/frontend/`. All of them run in CI. "Rehearsal"
means T4-402 on the development computer and "release" means T4-403 on the server, both recorded in #77.

| ID | Result | Automated evidence | Observed by hand |
|---|---|---|---|
| AT-401 | Pass | `Access/SetAdminTests.cs`: `Run_FirstTime_CreatesTheAdmin`, `Run_Again_ReplacesBothValuesAndSignsTheAdminOutEverywhere` | Rehearsal: `set-admin.ps1` run, then run again. Release: the Admin was created on the server. |
| AT-402 | Pass | `Access/PeopleTests.cs`: `Add_GivesALinkThatWorks_AndTheListFollowsItsUse`, `Rename_ChangesThatNameOnly_AndKeepsTheDeviceSignedIn`; `features/people/PeoplePage.test.tsx`; `e2e/people.spec.ts` | Rehearsal in two browsers; the maintainer accepted the pages. |
| AT-403 | Pass | `features/session/EntryPage.test.tsx`: "enters nobody when a link is only opened", "removes the code of a link pasted while the app is open"; `e2e/access.spec.ts`: "enters by keyboard, and going back does not find the code" | Release: the link stayed "never entered" until it was tapped. The code is in the address fragment, so a preview fetch never sends it to the server. |
| AT-404 | Pass | `Access/EnterTests.cs`: `Enter_OneLinkOnTwoDevices_BothAreIn_AndSigningOutEndsOneOnly`; `Access/SessionLifetimeTests.cs`: `Device_StaysSignedInUntil90DaysAfterItsLastUse`; `UnitTests/Access/SessionTests.cs` | Rehearsal in two browsers. |
| AT-405 | Pass | `Access/PeopleTests.cs`: `ReplaceLink_StopsTheOldLinkAndEveryDeviceOfThatPersonOnly`; `Access/SessionLifetimeTests.cs`: `ReplaceLink_SignsOutEveryDeviceOfThePerson` | Rehearsal: replacing a link. |
| AT-406 | Pass | `Access/PeopleTests.cs`: `Revoke_StopsThatPersonOnly_AndGivingAccessBackKeepsTheSamePerson`; `Access/SessionLifetimeTests.cs`: `Revoke_IsEffectiveOnTheNextRequest_ForThatPersonOnly` | Release: the phone was refused after being revoked. |
| AT-407 | Pass | `Access/ClosedByDefaultTests.cs`: `Send_WithoutSession_IsRefusedByEveryRouteThatIsNotPublic` walks every route the app maps | — |
| AT-408 | Pass | `Access/EnterTests.cs`: `Enter_UnknownReplacedOrRevoked_GetsIdenticalAnswers`; `Access/ProtectionTests.cs`: `Enter_EleventhAttempt_IsRefusedForThatAddressOnly_AndWorksAgainLater`; `Access/AdminSignInTests.cs`: the four limit tests, and `SignIn_FromAnotherAddressOfTheSameIpv6Network_SharesTheLimit` (new, F1); `Access/ClientAddressTests.cs` (new, F1) | — |
| AT-409 | Pass | `Access/PeopleTests.cs`: `EveryAdminRoute_RefusesAMember`, `TheAdminAndUnknownPeople_CannotBeChanged`; `features/session/AdminSignInPage.test.tsx`: "leads a member home"; `e2e/access.spec.ts`: "leads a member away from the management page" | — |
| AT-410 | Pass | `UnitTests/Access/SecretGeneratorTests.cs`: `CreateLinkCode_Has128RandomBits`, `Hash_OfTheValue_IsTheStoredHashAndNotTheValue`; `Access/ProtectionTests.cs`: `Log_OfAFullRun_HoldsNoCodeAndNoSessionValue`; `Access/AdminSignInTests.cs`: `Log_OfSigningIn_HoldsNoUsernameAndNoPassword`; `Access/PeopleTests.cs`: `ACode_AppearsOnlyInTheAnswerThatCreatesIt` | Rehearsal: no code, cookie or password in the logs or the database. The security review found no external resource; the content security policy allows only the site itself. |
| AT-411 | Pass | `Access/EnterTests.cs`: `Enter_SetsAProtectedCookie`; `Access/AdminSignInTests.cs`: `SignIn_IsTheAdmin_UntilSigningOut` (cookie properties); `Access/ProtectionTests.cs`: `Change_WithoutTheHeader_IsRefused`, `EveryAnswer_HasTheProtectiveHeaders` (now also HSTS and `nosniff`, F2 and I2) | — |
| AT-412 | Pass | `e2e/access.spec.ts`, `e2e/people.spec.ts` at 360, 768 and 1280 px, including by keyboard | The maintainer reviewed and accepted the Vietnamese pages (#77, T4-402). |
| AT-413 | Pass | gitleaks in `scripts/verify.sh repository` (CI job *Repository checks*): no leaks found | The security review found no real name, code or secret in the change; test names are invented. |
| AT-414 | Pass | `Access/AdminSignInTests.cs`: `SignIn_IsTheAdmin_UntilSigningOut`, `SignIn_WrongUsernameOrPassword_GetsIdenticalAnswersAndAlwaysChecksAPasswordHash`, `SignIn_LastsUntil7DaysAfterTheLastUse`; `Access/SetAdminTests.cs`: `Run_WithARefusedAnswer_ChangesNothing`, `Run_With12Characters_IsAccepted`; `UnitTests/Access/SessionTests.cs`: `IsValidFor_Admin_Lasts7Days` | Rehearsal: the Admin signed in and out on `/admin`. |

## 3. Security review (T4-501)

An independent reviewer, which did not write the change, read the whole of SPEC-004 (`da4282c^..c491382`, 152 files)
looking for ways in. It was a static review: it read each code path end to end and did not run the application.

### Findings and decisions

| ID | Severity | Finding | Decision |
|---|---|---|---|
| F1 | Low | The limit per address used the full address. One IPv6 /64 gives endless addresses, so a single home or phone could use up the Admin's total limit of 30 a minute and keep the Admin from signing in while it lasted. | **Fixed.** IPv6 addresses now count by their /64 network (`Api/Access/ClientAddress.cs`), for links and for the Admin. Tests: `ClientAddressTests`, `SignIn_FromAnotherAddressOfTheSameIpv6Network_SharesTheLimit`. **Remaining risk, accepted under DEC-404:** someone with six or more IPv4 addresses or /64 networks can still use up the total limit for as long as they keep trying. Password guessing stays capped at 30 a minute, and family links and existing Admin sessions are unaffected. |
| F2 | Low | No `Strict-Transport-Security`, so a typed or old `http://` address could be intercepted before Cloudflare redirects it. | **Fixed.** Every answer sends `Strict-Transport-Security: max-age=31536000`, without `includeSubDomains` (`Api/Security/SecurityExtensions.cs`). Test: `EveryAnswer_HasTheProtectiveHeaders`. |
| F3 | Low | The Admin's display name is their username. Nothing shows it today. | **Recorded as a rule for later specifications:** before any page shows the Admin's name to members, the Admin gets a display name separate from the username. |
| F4 | Low, not tested | After the code is removed from the address bar, the browser may still keep the original address in its history, so another person on a shared device could reopen it. | **Accepted risk,** within the one the specification already accepts ("whoever holds a link can enter"). On a shared device, the Admin replaces the link after use. Revisit if a later milestone needs stronger first-use protection. |
| I1 | Info | A real recovery left the copy of the backup in the database container; only the drill deleted it. | **Fixed** in the [home server runbook](../../operations/home-server-runbook.md) v1.2.1, Section 5 item 5. |
| I2 | Info | No `X-Content-Type-Options: nosniff`. It will matter once photos arrive (Milestone 4). | **Fixed** with F2. |
| I3 | Info | Entering deletes the device's previous session outside the transaction that saves the new one, so a failed save leaves the device signed out. | **Accepted.** Only the device's own convenience is affected; nobody gains access. |
| I4 | Info | Sessions have no absolute maximum lifetime: the 90 days restart with each use. | **Accepted.** This is what FR-410 asks for. |

### Checked and found sound

- **Closed by default (FR-412):** the fallback policy requires a session; only health, entry, Admin sign-in and the
  frontend files are open, and a test walks every mapped route.
- **Admin rights (FR-414):** the whole `/api/admin` group requires the Admin role, read from the database on every
  request; a personal link cannot carry it, and the Admin's own row cannot be changed through the people routes.
- **Sessions (NFR-405):** 256-bit random value, only its hash stored; cookie `__Host-`, `HttpOnly`, `Secure`,
  `SameSite=Strict`; lifetime, revoking and replacing enforced on the server on every request; a new value on every
  entry, so a planted session cannot be reused.
- **Codes (NFR-401, NFR-402):** 128 bits from a cryptographic generator, only the hash stored, looked up by hash;
  unknown, replaced and revoked codes give the same answer.
- **Admin password (NFR-410, FR-415):** PBKDF2 through ASP.NET Core Identity; a hash is always checked, so a wrong
  username and a wrong password take the same time; at least 12 characters; one Admin enforced by the database.
- **Other sites (DEC-403):** every change without the custom header is refused, and there is no CORS policy.
- **Logs and leaks (NFR-403):** no code, password, session value or address in the logs; the code never reaches the
  server, Cloudflare or a `Referer`; nothing is kept in browser storage; API answers are `no-store`.
- **Headers:** content security policy `default-src 'self'`, `frame-ancestors 'none'`, `no-referrer`,
  `X-Robots-Tag: noindex`, also on error answers.
- **Database:** queries are parameterized; the application role can use the tables but not change them.
- **Server procedures:** `set-admin.ps1` reads the password hidden and never puts it in a command; a restore closes
  every old link, session and Admin password before the application starts again.

**Not checked in the repository:** that Cloudflare replaces a `CF-Connecting-IP` header sent by a client. The limits
per address rely on it (DEC-404); the application itself is reachable only through the tunnel.

## 4. Requirement coverage

Every requirement in SPEC-004 §5 and §6 is a MUST for acceptance.

| Requirement | Evidence |
|---|---|
| FR-401 | AT-401 |
| FR-402, FR-403, FR-404 | AT-402 |
| FR-405 | AT-405 |
| FR-406, FR-407 | AT-406 |
| FR-408, FR-411 | AT-403 |
| FR-409, FR-410 | AT-404 |
| FR-412 | AT-407, Section 3 |
| FR-413 | AT-408 |
| FR-414 | AT-409, Section 3 |
| FR-415, FR-416 | AT-414 |
| NFR-401, NFR-402, NFR-403 | AT-410, Section 3 |
| NFR-404 | AT-408, Section 3 (F1) |
| NFR-405, NFR-406 | AT-411, Section 3 (F2) |
| NFR-407 | AT-412 |
| NFR-408 | AT-413 |
| NFR-409 | No real family photos: the app stores none yet; real use starts in Milestone 4. |
| NFR-410 | AT-414, Section 3 |

## 5. Observations

None of these blocks acceptance.

1. **The release came before the home server was complete.** T4-403 was done while the backup drive was still
   pending; backups are run by hand, to an unencrypted folder. This belongs to SPEC-003 and stays open in
   [#66](https://github.com/developzoneio/family-memories/issues/66).
2. **The tests with a database were not run on this computer** for the fixes of Section 3, because Docker was not
   running; the build passed and the new `ClientAddressTests` passed locally. All of them passed in CI on PR #89.

## 6. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-13 | 1.0.0 | First report: AT-401 … AT-414 all pass; security review with three fixes (issue #78). |
