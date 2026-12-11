# SPEC-004 — Technical Plan: Family Access

> **Milestone:** 3 — Authentication and family membership  
> **Source of truth:** [spec.md](spec.md) — SPEC-004 v1.0.0, approved 2026-12-11  
> **Status:** **Approved v1.0.3** — project maintainer, 2026-12-11 (stated in session)  
> **Version:** 1.0.3  
> **Last updated:** 2026-12-11

## 1. How it works

```text
Family member                                 Admin
https://<custom-domain>/#<code>               https://<custom-domain>/admin
        |                                             |
  "Vào Family Memories" button                  username + password
        |                                             |
  POST /api/access/enter                        POST /api/admin/sign-in
        └──────────────────┬──────────────────────────┘
                           v
        The API creates a session in the database and sets a cookie.
        Every later request looks the session up, so revoking works at once.
```

## 2. Plan decisions

| ID | Decision | Why, and what was not chosen |
|---|---|---|
| OQ-405 | **The link is `https://<custom-domain>/#<code>`.** | Browsers never send what follows `#` to a server. So the code cannot reach our logs, Cloudflare's, or the preview a messaging app makes (FR-408, NFR-403). With `/<code>`, as in the first example, it would reach all three. The maintainer checked on 2026-12-11 that Zalo keeps the part after `#`. |
| DEC-401 | **Sessions are rows in the database;** the cookie holds only a random value, and the database its hash. | Revoking is immediate (FR-406), and people stay signed in across releases. ASP.NET Core's own cookie needs encryption keys kept outside the container, and is not revoked at once. |
| DEC-402 | **ASP.NET Core Identity is not used,** except its password hashing. **This replaces Backend Design AUT-01.** | Identity manages many accounts with passwords, emails and recovery. Here one account has a password, so its tables and flows would be unused. Password hashing is the part that must not be written by hand. |
| DEC-403 | **Cross-site protection:** the cookie is `SameSite=Strict`, and the API refuses any change that lacks a custom header. | Other sites of the parent domain count as the same site, so the cookie setting alone is not enough. Resolves OQ-B02. |
| DEC-404 | **Attempts are limited** to 10 a minute per address for links and 5 a minute per address for the Admin, plus 30 a minute for the Admin in total. Counters are in memory. | Slows guessing without ever locking an account (NFR-404). The address comes from Cloudflare's `CF-Connecting-IP` header, trustworthy because only the tunnel can reach the app. It is not stored. |
| DEC-405 | **No generated API client.** The frontend calls the API through small handwritten functions. | Nine simple routes do not justify the OpenAPI and Orval tooling yet. Keeps OQ-F14 and OQ-F15 open until a milestone with more routes. |
| DEC-406 | **New tables stay in the `public` schema.** | The production database role has rights there only. A schema per module (Backend Design DAT-02, a proposal) would need a manual change on the server. |

## 3. Data

**`members`** — the Admin and every person, so that photos can later be attributed to either.

| Column | Notes |
|---|---|
| `id` | UUID version 7 |
| `name` | Shown in the app; up to 60 characters |
| `role` | `Admin` or `Member`. A database rule allows only one `Admin` |
| `link_hash` | SHA-256 of the code; empty for the Admin and after revoking |
| `username`, `password_hash` | Admin only |
| `access_changed_at` | When the link was created, replaced or revoked. Older sessions no longer count, and a device entering at that very moment is refused |
| `created_at`, `entered_at`, `last_used_at`, `revoked_at` | The state in FR-404 is worked out from these |

**`sessions`** — `id`, `member_id`, `token_hash`, `created_at`, `last_used_at`.

- Codes and session values are random, 128 and 256 bits. A plain SHA-256 is enough for random values; the password
  uses the slow hash of DEC-402.
- `last_used_at` is written at most every five minutes, to spare the database.
- A session ends 90 days after its last use, or 7 days for the Admin. Expired rows are deleted when someone signs in.
- Revoking, or creating a new link, deletes that person's sessions.

## 4. API

Everything requires a session unless stated otherwise. This is the default for every route, so a route added later is
protected even if its author forgets (FR-412). The frontend files stay public: they hold no data, and their source is
already public.

| Route | Who | Does |
|---|---|---|
| `POST /api/access/enter` | Anyone | Exchanges a code for a session |
| `GET /api/access/me` | Signed in | Name and role |
| `POST /api/access/sign-out` | Signed in | Ends this session |
| `POST /api/admin/sign-in` | Anyone | Exchanges username and password for a session |
| `GET /api/admin/people` | Admin | Lists people, without the Admin |
| `POST /api/admin/people` | Admin | Adds a person and returns the code of the link |
| `PATCH /api/admin/people/{id}` | Admin | Corrects the name |
| `POST /api/admin/people/{id}/link` | Admin | Creates a new link and returns its code; also gives access back |
| `POST /api/admin/people/{id}/revoke` | Admin | Revokes access |

- The API returns only the code of a link, because it does not know its own address. The page completes the link.
- A change to a person who is changed elsewhere at the same moment, for example in another tab, gets 409. It does not get
  401, which would look like the Admin being signed out.
- Refusals are the same whatever the reason (FR-413, FR-415). An unknown username takes as long as a wrong password.
- The cookie is `__Host-` prefixed, `HttpOnly`, `Secure` and `SameSite=Strict`.
- Every answer says `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex`. A content security policy lets the page
  run only its own scripts. API answers are never cached.

## 5. Admin command

`C:\FamilyMemories\set-admin.ps1` runs a command inside the application container. It asks for the username, and twice
for the password, hidden; it refuses fewer than 12 characters, and signs the Admin out everywhere. Locally,
`dotnet run -- set-admin` does the same.

## 6. Frontend

| Address | Signed out | Member | Admin |
|---|---|---|---|
| `/` | "Ask for a link" message, or the button when the address holds a code | The app | The app |
| `/admin` | Admin sign-in | Leads to `/` | Management page |

- The menu entry **Thành viên** opens the management page for the Admin. Members do not see it.
- A new link is shown once, with a copy button and a warning that it will not be shown again.
- Revoking and replacing ask for confirmation.
- Any request refused for lack of a session returns to the entry page.
- Libraries already chosen for this milestone: TanStack Query, React Hook Form, Zod, and MSW for tests.

## 7. Tests

- **Backend:** first unit test project (Backend Design ARC-08); integration tests against PostgreSQL. One test lists every
  API route of the application and checks that it refuses a request without a session, except the known public ones.
- **Frontend:** component tests, and browser tests at the three widths with a simulated API.
- **Server:** the release and Admin command are tried on the development computer, as in SPEC-003 Slice 2.

## 8. Release and restore

The release adds two tables and changes nothing existing, so rolling back needs no database change.

**A restored backup brings back old access:** links revoked or replaced after that backup, and an older Admin password,
would work again. The list of people does not show a replaced link, so comparing it is not enough. The runbook therefore
closes all access before the restored database is used: it deletes every session and the Admin's password hash, and
revokes everyone. Afterwards the Admin sets a new password, and gives each person a new link. A restore drill changes
nothing.

## 9. Traceability

| Requirement | Design | Evidence |
|---|---|---|
| FR-401, NFR-410 | §5 | AT-401, AT-414 |
| FR-402 to FR-404 | §3, §4, §6 | AT-402 |
| FR-405 to FR-407 | §3, §4 | AT-405, AT-406 |
| FR-408, FR-411 | OQ-405, §6 | AT-403 |
| FR-409, FR-410 | DEC-401, §3 | AT-404 |
| FR-412 | §4, §7 | AT-407 |
| FR-413, NFR-404 | DEC-404, §4 | AT-408 |
| FR-414 | §4, §6 | AT-409 |
| FR-415, FR-416 | §3, §4, §6 | AT-414 |
| NFR-401 to NFR-403 | OQ-405, §3 | AT-410 |
| NFR-405, NFR-406 | DEC-403, §4 | AT-411 |
| NFR-407 | §6 | AT-412 |
| NFR-408, NFR-409 | §7 | AT-413 |

## 10. Risks

| ID | Risk | Response |
|---|---|---|
| R-401 | A messaging app breaks links that contain `#` | Checked on Zalo (OQ-405). Another app: send the link another way |
| R-402 | An attacker floods the Admin sign-in, so the Admin is slowed down too | Passes when the flood stops; an Admin already signed in is not affected |
| R-403 | A restored backup reopens old access | The runbook closes all access first (§8) |

## 11. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-11 | 0.1.0 | First draft. |
| 2026-12-11 | 1.0.0 | **Approved** by the project maintainer, who also confirmed that Zalo keeps the link intact (OQ-405). |
| 2026-12-11 | 1.0.1 | Added `members.access_changed_at` (§3), approved with Slice 1. |
| 2026-12-11 | 1.0.2 | The API returns the code of a link, and 409 for a simultaneous change (§4), approved with Slice 2. |
| 2026-12-11 | 1.0.3 | A restore closes all access (§8), approved with Slice 4. |
