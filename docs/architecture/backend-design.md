# Family Memories — Backend Design

> **Document ID:** DES-002  
> **Version:** 1.9.0  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-11-27 (stated in session; confirmed by merging
> PR [#35](https://github.com/developzoneio/family-memories/pull/35)). v1.1.0 confirms the Milestone 1
> proposals ratified with the SPEC-001 plan (issue #9)  
> **Created:** 2026-11-27  
> **Owner:** Project maintainer  
> **Tracking:** GitHub issue [#3](https://github.com/developzoneio/family-memories/issues/3) (DES-002, DOC-02, GAP-03,
> GAP-06, GAP-12; SPEC-001 OQ-002)

> **Hosting changed, 2026-12-10:** production runs on the maintainer's home server
> ([ADR-003](../adr/ADR-003-home-server-deployment.md), [plan](../specs/003-home-server-deployment/plan.md)); Azure is
> deferred. Rows that still name Azure are history; media storage is decided by
> [SPEC-005](../specs/005-photo-upload/spec.md).

## 1. Purpose and how to read this document

This document is the backend architecture baseline for Family Memories: the technology stack, the solution structure,
the cross-cutting rules every backend change follows, and the direction for later capabilities. It does **not** design
individual features. API endpoints, tables and workflows for authentication, media, posts, albums and notifications
belong in the specification of the milestone that delivers them (Product Requirements MS-05).

Every statement carries one label, with the same meaning as in the
[Product Requirements baseline](../product/requirements.md):

| Label | Meaning |
|---|---|
| **Confirmed** | Backed by a source in Section 2: an explicit maintainer decision, or an approved or accepted repository document. |
| **Proposal** | Suggested by this document or by a draft, and not explicitly decided by the maintainer. |
| **Open** | Not decided. Tracked in Section 15, usually with the milestone that must decide it. |

## 2. Sources

| Key | Source | Date | Notes |
|---|---|---|---|
| M | Maintainer decisions in the Claude Code session that drafted this document | 2026-11-27 | Answers chosen from offered options (quoted in the rows that cite M). |
| CS | Maintainer coding standards (the maintainer's global engineering rules) | Current | Summarized in Section 12. The maintainer chose to adopt them as project rules. |
| DES-001 | [Product Requirements baseline](../product/requirements.md) | Approved v1.0.0, 2026-11-27 | Product scope that drives this design. |
| ADR-001 | [ADR-001 Azure deployment target](../adr/ADR-001-azure-deployment-target.md) | Accepted, 2026-11-27 | Hosting services, including the ASP.NET Core API and PostgreSQL Flexible Server. |
| SPEC-001 | [SPEC-001 Project Foundation](../specs/001-project-foundation/spec.md) | Approved v1.1.0; amended to v1.2.0 by this change | Foundation behavior, including the health contract. |
| SPEC-002 | [SPEC-002 Azure Deployment](../specs/002-azure-deployment/spec.md) | Draft v0.1.0 | Supports **Proposal** labels only. |
| PLAN-001 | [SPEC-001 technical plan](../specs/001-project-foundation/plan.md) | Approved v1.0.0, 2026-11-29 (issue #9) | Supports **Confirmed** labels for the decisions the maintainer ratified with the plan, cited as `PLAN-001 (#9)`; other plan content supports **Proposal** labels only. |
| VER | Official lifecycle pages, checked 2026-11-27 | 2026-11-27 | [.NET support policy](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core); [PostgreSQL 18 GA on Azure Flexible Server](https://techcommunity.microsoft.com/blog/adforpostgresql/postgresql-18-now-ga-on-azure-postgres-flexible-server/4469802); [Azure PostgreSQL January 2026 release notes](https://learn.microsoft.com/en-us/azure/postgresql/release-notes-maintenance/2026-january); [Npgsql EF Core 10.0 release notes](https://www.npgsql.org/efcore/release-notes/10.0.html). |

**Earlier Backend Design sessions.** Three earlier ChatGPT conversations (*Đề xuất Backend Design*, *Cập nhật Backend
Design* and the consolidated *Backend Design*, 2026-11-10) could not be recovered (product-evidence export, PRD-J14,
PRD-K09). The maintainer chose to decide the backend afresh in session instead of recovering them. This document
therefore **replaces** those earlier designs; nothing from them is carried over.

## 3. Design drivers

| ID | Driver | Label | Source |
|---|---|---|---|
| DRV-01 | One deployment serves **one family**; no multi-tenancy. | Confirmed | DES-001 FAM-01 |
| DRV-02 | Two roles, **Admin** (exactly one) and **Member**; members enter through personal, revocable links. | Confirmed | DES-001 USR-04, USR-05, FAM-03 |
| DRV-03 | **Medium scale:** up to 50 members and about 10,000 photos a year, with few members online at once. | Confirmed | DES-001 QLT-01 |
| DRV-04 | Photos only (JPEG, PNG, HEIC, up to 25 MB); each kept as an unchanged original plus an optimized rendition. | Confirmed | DES-001 CAP-01, CAP-02, CAP-10 |
| DRV-05 | Content is **never shared outside the family**; no real family data in production before authentication exists. | Confirmed | DES-001 PRV-02, PRV-05 |
| DRV-06 | Production on the maintainer's Windows home server, published through Cloudflare Tunnel. Requests are limited to 100 MB. | Confirmed | ADR-003 |
| DRV-07 | The backend is maintained by a very small team, so operational and structural simplicity beats flexibility. | Proposal | This document; follows from DRV-03 |

## 4. Technology stack

| ID | Area | Decision | Label | Source |
|---|---|---|---|---|
| STK-01 | Runtime | **.NET 10 (LTS)**, supported until 2028-11-14. Pin the SDK in `global.json`. | Confirmed | M ("dùng .NET 10"); VER |
| STK-02 | Web framework | **ASP.NET Core** on .NET 10. | Confirmed | ADR-001 (Decision); M |
| STK-03 | Database engine | **PostgreSQL 18** in a container, in production and locally. | Confirmed | M ("PG 18 + EF Core 10 migrations"); SPEC-003 plan (#60) |
| STK-04 | Fallback engine | The maintainer allowed Microsoft SQL Server **only if PostgreSQL could not be used**. PostgreSQL 18 is supported by the data provider, so SQL Server is **not adopted**. | Confirmed | M; VER |
| STK-05 | Data access | **EF Core 10** with the **Npgsql** provider (`Npgsql.EntityFrameworkCore.PostgreSQL` 10.x). | Confirmed | M; VER |
| STK-06 | Schema changes | **EF Core migrations only.** Migrations are applied by an explicit command, never automatically at application startup. | Confirmed | M; SPEC-001 FR-007 |
| STK-07 | Tests | **xUnit v3** on Microsoft Testing Platform for unit and integration tests; ASP.NET Core `WebApplicationFactory` for API tests; **Testcontainers** for a disposable PostgreSQL 18 database, locally and in CI (no CI service container), so that a test can stop the database (SPEC-001 AT-003) and restart it (AT-005). | Confirmed | PLAN-001 §2 (xUnit, integration tooling); this document (Testcontainers); PLAN-001 (#9) |
| STK-08 | Local database | PostgreSQL 18 in Docker Compose with a named volume. | Confirmed | PLAN-001 §2, §6; SPEC-001 OQ-004; SPEC-001 OQ-004 (resolved, #6) |

## 5. Architecture style and solution structure

| ID | Statement | Label | Source |
|---|---|---|---|
| ARC-01 | The backend is **one deployable application** (a monolith) structured with **Clean Architecture** layers. | Confirmed | M ("Clean Architecture layers"); SPEC-003 plan (#60) |
| ARC-02 | **Dependency rule:** dependencies point inward only. Domain depends on nothing; Application depends on Domain; Infrastructure implements Application interfaces; Api is the composition root that references Application and Infrastructure. | Confirmed | M (inherent to Clean Architecture) |
| ARC-03 | Four production projects: `FamilyMemories.Domain`, `FamilyMemories.Application`, `FamilyMemories.Infrastructure`, `FamilyMemories.Api`. | Confirmed | This document; PLAN-001 (#9) |
| ARC-04 | Feature modules (Membership, Media, Posts, Albums, Notifications) are **folders and namespaces inside each layer**, not separate projects. A module may become its own project later only if it needs a hard boundary. | Proposal | This document |
| ARC-05 | Use cases are plain handler or service classes in Application, registered with dependency injection. **No mediator library** (for example MediatR, which moved to a commercial license in 2025): at this scale direct calls are simpler. | Proposal | This document |
| ARC-06 | HTTP endpoints use **ASP.NET Core Minimal APIs**, grouped per module with route groups. Endpoints translate HTTP to use-case calls and contain no business rules. | Confirmed | This document; PLAN-001 §2 ("minimal initial API"); PLAN-001 (#9) |
| ARC-07 | In Milestone 1, Domain and Application stay **empty apart from structure**. The only behavior is the health endpoints and the database connection, as SPEC-001 requires. | Confirmed | SPEC-001 §8; PLAN-001 R-004; PLAN-001 (#9) |
| ARC-08 | Test projects: `FamilyMemories.UnitTests` (Domain and Application) and `FamilyMemories.IntegrationTests` (Api and Infrastructure against PostgreSQL). Milestone 1 creates only `FamilyMemories.IntegrationTests`, because Domain and Application are empty (ARC-07); `FamilyMemories.UnitTests` is created with the first Domain or Application code (Milestone 3). | Confirmed | This document; PLAN-001 §4; PLAN-001 (#9) |

```text
src/backend/
├── FamilyMemories.Domain/           # entities, value objects, domain exceptions; no dependencies
├── FamilyMemories.Application/      # use cases, interfaces (ports); depends on Domain
├── FamilyMemories.Infrastructure/   # EF Core DbContext, migrations, storage; implements Application
└── FamilyMemories.Api/              # Minimal API endpoints, health checks, DI composition root
tests/backend/
├── FamilyMemories.UnitTests/          # from Milestone 3 (ARC-08)
└── FamilyMemories.IntegrationTests/
```

```text
Browser ──> Cloudflare Tunnel ──────────────> FamilyMemories.Api (also serves the React files)
                                                │  references
                                  ┌─────────────┴─────────────┐
                                  v                           v
                    FamilyMemories.Application ◄── FamilyMemories.Infrastructure ──> PostgreSQL 18
                                  │                (implements interfaces)
                                  v
                       FamilyMemories.Domain
```

## 6. API conventions

| ID | Statement | Label | Source |
|---|---|---|---|
| API-01 | Every browser-reachable endpoint lives under **`/api`**, because every other path belongs to the frontend, which the API serves in production. The same paths are used locally (through the Vite dev proxy). | Confirmed | M; SPEC-003 plan (#60) DEP-01 |
| API-02 | Health endpoints are **`GET /api/health/live`** and **`GET /api/health/ready`**. This replaces `/health/live` and `/health/ready` and amends SPEC-001 FR-003/FR-004 (v1.2.0). | Confirmed | M ("/api/health/live and /api/health/ready") |
| API-03 | Liveness runs no dependency checks. Readiness checks the database. Payloads stay minimal (`{ "status": "healthy" }` / `{ "status": "unhealthy" }`) and expose no hosts, names, versions or errors. Built on ASP.NET Core health checks. | Confirmed (behavior) / Proposal (mechanism) | SPEC-001 FR-003 … FR-005, §7; this document |
| API-04 | Paths are grouped by module, for example `/api/membership/...` and `/api/media/...`. JSON uses camelCase (the ASP.NET Core default). | Proposal | This document |
| API-05 | Errors are returned as **Problem Details** (RFC 9457) with no stack traces or internal details. The health endpoints keep their minimal `{ "status": ... }` shape (SPEC-001 §7) and do not use Problem Details. | Confirmed | This document; SPEC-001 FR-005, FR-011; PLAN-001 (#9) |
| API-06 | No API versioning for now: the React app is the only client and ships together with the API. | Proposal | This document |

## 7. Data and persistence

| ID | Statement | Label | Source |
|---|---|---|---|
| DAT-01 | One application database on PostgreSQL 18, accessed through one EF Core `DbContext` in Infrastructure. | Confirmed | This document; PLAN-001 (#9) |
| DAT-02 | All tables stay in the `public` schema, the only one where the production database role has rights. A schema per module was proposed and not adopted. | Confirmed | SPEC-004 plan DEC-406 |
| DAT-03 | Identifiers are UUID version 7, generated in the application (`Guid.CreateVersion7()`), so they sort by creation time. | Proposal | This document; VER (PostgreSQL 18 also offers `uuidv7()`) |
| DAT-04 | Timestamps are stored as UTC `timestamptz` and read through `TimeProvider` so that tests can control time. | Proposal | This document |
| DAT-05 | Locally, migrations run with a documented `dotnet ef database update` command. In production, the release script runs the migration program contained in the image. | Confirmed | M; SPEC-001 FR-007; SPEC-003 plan (#60) §5 |
| DAT-06 | The baseline migration in Milestone 1 creates **no product tables** (family, identity, photos, albums). Each later specification adds its own tables. | Confirmed | PLAN-001 §6; SPEC-001 §8; PLAN-001 (#9) |
| DAT-07 | Restarting the API or the database never deletes data; a reset is an explicit, clearly destructive command. | Confirmed | SPEC-001 FR-008 |

## 8. Authentication and authorization (direction for M3)

| ID | Statement | Label | Source |
|---|---|---|---|
| AUT-01 | Members enter with a personal link, and the single Admin with a username and password. Both get a **session stored in the application's PostgreSQL database**. **ASP.NET Core Identity is not used,** except its password hashing; this replaces the decision of 2026-11-27. No external identity provider. | Confirmed | SPEC-004 plan DEC-401, DEC-402 |
| AUT-02 | The browser session is a **secure, HttpOnly cookie** holding a random value. Because the frontend and `/api` share one origin, no CORS policy is needed. | Confirmed | SPEC-004 plan DEC-401, DEC-403 |
| AUT-03 | Two roles, **Admin** and **Member**, as ASP.NET Core authorization policies. **Every route requires a session by default;** only health, entering and the Admin sign-in are open. | Confirmed | DES-001 USR-04; SPEC-004 plan §4 |
| AUT-04 | Personal links carry a random code of at least 128 bits. Only a hash is stored. The Admin can revoke or replace a link. | Confirmed | SPEC-004 (M, 2026-12-11) NFR-401, NFR-402 |
| AUT-05 | No endpoint that writes data is exposed without authentication. | Confirmed | SPEC-001 §6; PLAN-001 §1 |
| AUT-06 | Members have no password; the Admin has one, replaced by a command on the server. No second step. Requests that change something need a custom header, besides a `SameSite=Strict` cookie. | Confirmed | SPEC-004; SPEC-004 plan DEC-403 |

## 9. Media, background work and other capabilities (direction for M4 and later)

| ID | Statement | Label | Source |
|---|---|---|---|
| MED-01 | Photo files are stored **on the home server's disk, outside the database**. The manual backup copies new originals to the external drive; renditions are not backed up and are made again after a restore. Azure Blob Storage is not used. | Confirmed | SPEC-005 (M, 2026-12-14) §2, FR-515, FR-516 |
| MED-02 | The browser sends **each photo to the API in its own request**, through Cloudflare Tunnel; there is no direct-to-storage upload. One photo per request stays under Cloudflare's 100 MB limit and the API's request limit. Photo files are served only through the API, to people with access. | Confirmed | SPEC-005 (M, 2026-12-14) §2, FR-504, FR-514 |
| MED-03 | Originals are stored unchanged. Three renditions, about 400 px, about 1280 px and about 2048 px on the long edge, in WebP, turned upright and without location or camera data, are created **asynchronously** after upload with **Magick.NET** (Q8, Apache-2.0), which reads HEIC on Linux with nothing installed in the image. | Confirmed | DES-001 CAP-02; SPEC-005 (M, 2026-12-14) FR-505 … FR-508; SPEC-005 plan DEC-501, DEC-509, DEC-513 |
| MED-04 | Background work runs **inside the API process** as a hosted background service. For renditions, the state lives in each photo's row (claimed with `FOR UPDATE SKIP LOCKED`, 3 tries), with no separate job table. No message broker. A general job table can come with notifications, if they need one. | Confirmed (renditions) / Proposal (notifications) | SPEC-005 plan DEC-505; DRV-03, DRV-07 |
| MED-05 | Notifications are stored in PostgreSQL and shown in-app. Whether they are pushed in real time (for example SignalR) or fetched by polling is decided in the notifications specification. | Confirmed (in-app) / Open (delivery) | DES-001 CAP-13; OQ-B08 |
| MED-06 | Search and filter (by date, album or uploader) are plain PostgreSQL queries; no separate search engine. | Proposal | DES-001 CAP-14; DRV-03 |

## 10. Configuration, secrets and logging

| ID | Statement | Label | Source |
|---|---|---|---|
| CFG-01 | All configuration is read through the .NET configuration system, so environment variables and secret files override settings files without code changes. | Confirmed | PLAN-001 R-005; PLAN-001 (#9) |
| CFG-02 | Configuration is bound to typed options and **validated at startup**; a missing or invalid value stops the API with an actionable message that contains no secret. Startup validation checks **presence and format only, never database connectivity**: an unreachable database is a readiness failure (HTTP 503), not a startup failure (SPEC-001 AT-003). | Confirmed | PLAN-001 §6; SPEC-001 FR-006, FR-011; PLAN-001 (#9) |
| CFG-03 | Secrets are never committed. Locally they live in .NET user secrets or an untracked `.env`; on the home server they come from **protected files** mounted into the container. | Confirmed | SPEC-001 FR-006, NFR-001; SPEC-003 plan (#60) §4 |
| LOG-01 | Logging uses `Microsoft.Extensions.Logging` with structured message templates and a correlation ID per request. The correlation ID is the W3C trace ID that ASP.NET Core already creates (`Activity`); no custom middleware. | Confirmed | PLAN-001 §3; PLAN-001 (#9) |
| LOG-02 | Logs never contain secrets, tokens, connection strings or **personal content** (names, emails, captions, photo data). When an error is logged with "the values that caused it" (CS), those values are **identifiers** such as member or photo IDs. | Confirmed | SPEC-001 NFR-001, FR-005; CS; this document; PLAN-001 (#9) |
| LOG-03 | The server checks `/api/health/ready` at the public address and pings Healthchecks.io, which emails the maintainer when pings stop. The API sends no telemetry. | Confirmed | SPEC-003 plan (#60) OQ-306 |

## 11. Error handling

| ID | Statement | Label | Source |
|---|---|---|---|
| ERR-01 | Business errors are signalled with **custom domain exceptions** only, for example `InviteLinkExpiredException`. No `throw new Exception(...)` and no `Result<T>` types. | Confirmed | CS |
| ERR-02 | Domain exceptions derive from a small set of abstract base classes in Domain (for example not found, conflict, forbidden, validation), and **one** ASP.NET Core exception handler in Api maps each base class to an HTTP status and a Problem Details body. Unknown exceptions become HTTP 500 with no details. | Confirmed (single exception handler; unknown exceptions become HTTP 500 with no details) / Proposal (exception base classes, from Milestone 3) | This document; PLAN-001 (#9) |
| ERR-03 | `try`/`catch` is used at the **smallest scope** around the call that can fail, never around a whole flow, and the log entry includes the values that caused the failure (see LOG-02). | Confirmed | CS |

## 12. Engineering conventions

The maintainer's coding standards are project rules for all C# code. Summary:

| ID | Rule | Label | Source |
|---|---|---|---|
| CON-01 | Negation is written `== false` (`if (isValid == false)`); `TryParse`/`TryGetValue` results are compared with `== true`. | Confirmed | CS |
| CON-02 | `if` blocks always use braces, even for one statement. | Confirmed | CS |
| CON-03 | Maximum line length 120 characters; indentation 4 spaces, no tabs. | Confirmed | CS |
| CON-04 | No static classes with static methods; use a `static readonly` instance instead. | Confirmed | CS |
| CON-05 | **Exception to CON-04:** C# requires extension methods to be declared in static classes. Static classes are therefore allowed **only** to hold extension methods, such as service registration (`AddInfrastructure`) and endpoint mapping (`MapMembershipEndpoints`). | Confirmed | M (OQ-B09, 2026-11-27) |
| CON-06 | Naming: PascalCase for types and public members; `I` prefix for interfaces; `_camelCase` for private fields; camelCase for parameters and locals; `ALL_UPPER_CASE` for constants; `Exception` suffix for exceptions; `is`/`was`/`has` prefix for booleans; plural names for collections. | Confirmed | CS |
| CON-07 | Member order: public, then protected, then private; within each, constants, then static, then instance. Private fields in the order settings/options, logger, cache, data access, business logic, other. | Confirmed | CS |
| CON-08 | Size limits: a class at most 1,000 lines; a method at most 100 lines, aiming for 30–50. | Confirmed | CS |
| CON-09 | Comments sit on their own line, start with an uppercase letter and are written in English; no comments at the end of a code line. | Confirmed | CS |
| CON-10 | Rules that have an analyzer (formatting, braces IDE0011, naming IDE1006) are enforced with `.editorconfig` and `dotnet format --verify-no-changes` in CI. Rules without one (line length CON-03, `== false` CON-01) are checked in review. **IDE0100** (remove redundant equality) is disabled because it contradicts CON-01. The analyzer list is verified when the solution is created (Slice 1). | Confirmed | This document; SPEC-001 FR-013; PLAN-001 (#9) |

## 13. Scale and deliberate simplicity

| ID | Statement | Label | Source |
|---|---|---|---|
| SCL-01 | One API container and one PostgreSQL container are enough for DRV-03; the design does not need horizontal scaling. | Proposal | DRV-03 |
| SCL-02 | Not adopted: microservices, a message broker, a distributed cache (for example Redis), a separate search engine, a mediator library, multi-tenancy, infrastructure as code. | Confirmed (multi-tenancy, infrastructure as code) / Proposal (the rest) | DES-001 OUT-04; ADR-001; this document |

## 14. Superseded and changed decisions

| Before | Now | Source |
|---|---|---|
| Health routes `/health/live` and `/health/ready` (SPEC-001 v1.1.0). | `/api/health/live` and `/api/health/ready` (SPEC-001 v1.2.0). | M; API-02 |
| PostgreSQL 17 proposed in the draft plan. | PostgreSQL 18. | M; STK-03 |
| Two projects (Api, Infrastructure) proposed in the draft plan. | Four Clean Architecture projects. | M; ARC-01, ARC-03 |
| Earlier ChatGPT Backend Design sessions (not recovered). | This document. | M; Section 2 |

## 15. Open questions

| ID | Question | Decide in |
|---|---|---|
| OQ-B01 | **Resolved 2026-12-11:** personal links for members, username and password for the Admin (SPEC-004). | — |
| OQ-B02 | **Resolved 2026-12-11:** a custom header and a `SameSite=Strict` cookie (SPEC-004 plan DEC-403). | — |
| OQ-B03 | **Resolved 2026-12-14:** Magick.NET; two WebP renditions at quality 75 and 82 (MED-03; SPEC-005 plan DEC-501, DEC-509); a third at quality 80 since 2026-12-24 (DEC-513). | — |
| OQ-B04 | **Resolved 2026-12-14:** a Windows folder mounted into the container, served through the API (MED-01, MED-02; SPEC-005 plan DEC-502, §4). | — |
| OQ-B05 | **Resolved 2026-12-14** for renditions: state on the photo row, 3 tries (MED-04; SPEC-005 plan DEC-505). | — |
| OQ-B06 | **Resolved 2026-12-10:** password from a protected secret file (SPEC-003 plan §4; formerly Key Vault), with a database role separate from the administrator (SPEC-002 plan, #25). Original question: how the API authenticates to PostgreSQL in Azure: password from Key Vault or Microsoft Entra managed identity. | SPEC-002 |
| OQ-B07 | **Resolved 2026-12-10:** the maintainer's machine (DAT-05). | SPEC-002 OQ-206 |
| OQ-B08 | Real-time notification delivery or polling. | Notifications specification |
| OQ-B09 | **Resolved 2026-11-27:** static classes are allowed only to hold extension methods (CON-05). | — |

## 16. Change history

| Date | Version | Change |
|---|---|---|
| 2026-11-27 | 0.1.0 | First baseline from maintainer decisions in session (.NET 10; PostgreSQL 18 with EF Core 10 migrations; Clean Architecture; ASP.NET Core Identity; `/api/health/*` routes; extension-method exception CON-05), the maintainer's coding standards, ADR-001, SPEC-001 and the approved Product Requirements. Pending maintainer review. |
| 2026-11-27 | 1.0.0 | Approved by the maintainer after review of PR #35. No content change from the reviewed draft. Open questions OQ-B01 … OQ-B08 move to the specifications named in Section 15. |
| 2026-11-29 | 1.1.0 | Confirmed the Milestone 1 proposals ratified with the SPEC-001 plan (issue #9, source `PLAN-001 (#9)`): ARC-03, ARC-06, ARC-07, ARC-08 (UnitTests from Milestone 3), STK-07 (xUnit v3, Testcontainers locally and in CI), STK-08 (synchronized with #6), DAT-01, DAT-06, CFG-01, CFG-02 (no connectivity check at startup), LOG-01 (W3C trace ID), LOG-02, API-05 (health keeps its own shape), ERR-02 (single handler; base classes stay Proposal), CON-10 (analyzer and review split, IDE0100 disabled). Still Proposal, deferred to the milestone that needs them: ARC-04, ARC-05, DAT-02 … DAT-04 (Milestone 3) and the DAT-05 bundle (SPEC-002). |
| 2026-12-10 | 1.2.0 | Recorded the approved SPEC-002 plan (issue #25): DAT-05 (no migration bundle) and LOG-03 Confirmed; OQ-B06 and OQ-B07 resolved. |
| 2026-12-10 | 1.3.0 | ADR-003: DRV-06 names the home server; hosting notice added. |
| 2026-12-10 | 1.4.0 | Rows that named Azure synchronized with the approved SPEC-003 plan (issue #60). DAT-05 returns to a migration program. MED-01 and MED-02 wait for Milestone 4. |
| 2026-12-11 | 1.5.0 | SPEC-004 approved: AUT-01, AUT-04, AUT-06; OQ-B01 resolved. |
| 2026-12-11 | 1.6.0 | SPEC-004 plan approved: AUT-01 (no ASP.NET Core Identity), AUT-02, AUT-03, AUT-06 and DAT-02 Confirmed; OQ-B02 resolved. |
| 2026-12-14 | 1.7.0 | SPEC-005 approved: MED-01 and MED-02 Confirmed on the home server instead of Azure Blob Storage; MED-03 Confirmed except the library; OQ-B03 and OQ-B04 partly resolved; OQ-B03 … OQ-B05 move to the SPEC-005 plan. |
| 2026-12-14 | 1.8.0 | SPEC-005 plan approved: MED-03 (Magick.NET) and MED-04 (state on the photo row) Confirmed; OQ-B03 … OQ-B05 resolved. |
| 2026-12-24 | 1.9.0 | SPEC-005 v1.2.0 and its plan v1.6.0 approved: MED-03 has a third rendition of about 1280 px. |
