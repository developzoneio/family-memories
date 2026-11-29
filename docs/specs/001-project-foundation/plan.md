# SPEC-001 — Technical Implementation Plan

> **Project:** Family Memories  
> **Milestone:** 1 — Project Foundation & Local Development  
> **Source of truth:** [`spec.md`](./spec.md) — SPEC-001 v1.2.0, approved by the project maintainer on 2026-11-27 (PR #35)  
> **Status:** Planning draft v0.1 — technical stack aligned with the approved Backend and Frontend Designs; development OS, local infrastructure and CI decided 2026-11-29 (issue #6); the plan itself still requires approval  
> **Last updated:** 2026-11-29  
> **Planning rule:** Do not implement product features excluded by SPEC-001. Changes to observable requirements must be made in `spec.md` first.

## 1. Goal and boundaries

Deliver a reproducible, privacy-preserving developer foundation that supports a family-private web application in later specs. A clean checkout on one documented development OS must launch a responsive React shell, ASP.NET Core API, and local database, support repeatable database migrations, expose distinct liveness and readiness endpoints, and pass local and pull-request CI checks.

In scope: project layout, developer bootstrap, configuration, health checks, empty/baseline database migration, web shell, tests, CI, and README. Out of scope: auth, family membership, photo upload or storage, timeline, albums, notifications, production deployment, and real family data. In particular, **do not build unauthenticated write APIs**.

## 2. Technology decisions — proposed, not yet ratified

Backend rows marked **Decided** are recorded in the [Backend Design](../../architecture/backend-design.md) (DES-002, issue #3); the development OS, local infrastructure and CI rows were decided by the maintainer under issue #6 and are owned by this plan ([Technical Design](../../architecture/technical-design.md) OWN-01g). The other rows are engineering proposals, not decisions established by SPEC-001. Check them against the previous technical design; if that design differs, preserve the prior decision or document an explicit Architecture Decision Record (ADR).

| Area | Proposed choice | Rationale / restriction |
|---|---|---|
| Repository | GitHub monorepo | One PR validates backend, frontend and infra together. |
| Backend | **Decided:** ASP.NET Core on .NET 10 LTS | Supported until 2028-11-14. Backend Design STK-01, STK-02. |
| Backend style | **Decided:** Clean Architecture (Domain, Application, Infrastructure, Api) | Modules are folders inside each layer; Domain and Application stay empty in SPEC-001. Backend Design ARC-01 … ARC-07. |
| Database | **Decided:** PostgreSQL 18 | GA on Azure Database for PostgreSQL Flexible Server. Backend Design STK-03. |
| Data layer | **Decided:** EF Core 10 with Npgsql; EF Core migrations applied by an explicit command | Never at startup. Backend Design STK-05, STK-06, DAT-05. |
| Frontend | **Decided:** React 19, TypeScript ~6.0 (strict), Vite 8, React Router 8, i18next with react-i18next, Node 24 | Responsive browser-first app, fast local developer feedback. Decided by the maintainer in session on 2026-11-29 and recorded in the [Frontend Design](../../architecture/frontend-design.md) (DES-003, approved v1.0.0) FTC-01 … FTC-12, FTC-24. TypeScript 7 is not used because typescript-eslint does not support it yet. |
| Styling | **Decided:** Tailwind CSS 4 with shadcn/ui and Lucide icons; fonts self-hosted through Fontsource | Frontend Design FTC-05, FTC-06, FTC-24. Do not substitute a different design library or mockup; implement only the minimal shell described in Frontend Design Section 10. Libraries for later milestones (TanStack Query, Orval, forms, upload, viewer, virtual lists, MSW) are chosen but installed only in the milestone that needs them (FTC-23). |
| Local infrastructure | **Decided:** PostgreSQL 18 in Docker Compose with a named volume; the API and frontend run with the native .NET and Node toolchains inside WSL2 | DB reproducibility and source-level debugging; no public router configuration. Docker is also required by Testcontainers (Backend Design STK-07). Decided by the maintainer on 2026-11-29 (OQ-004, issue #6). **Proposal:** Docker Desktop with WSL integration enabled for the Ubuntu distribution; Docker Engine installed inside Ubuntu is an equivalent alternative and changes only the README prerequisites. |
| Development OS | **Decided:** Windows 11 with WSL2, Ubuntu 24.04 LTS; the repository is cloned inside the WSL file system and all commands run in the Ubuntu shell | Acceptance (AT-001, NFR-005) is verified on this one environment. It matches the Linux CI runner and the Linux App Service (ADR-001), so case-sensitive paths and line endings behave as in CI and production. Windows native, macOS and other Linux distributions are not verified. Decided by the maintainer on 2026-11-29 (OQ-003, issue #6). |
| CI | **Decided:** GitHub Actions on Ubuntu runners | Pull-request checks without personal credentials; free standard runners for this public repository; a PostgreSQL 18 service container for integration tests. Decided by the maintainer on 2026-11-29 (OQ-005, issue #6). This does not decide how code is deployed to Azure (SPEC-002 OQ-204). |
| Backend tests | xUnit, `WebApplicationFactory`, Testcontainers (PostgreSQL 18) — proposed in Backend Design STK-07 | Tests for status semantics, readiness failure, and no sensitive output. |
| Frontend tests and checks | **Decided:** Vitest / Testing Library; Playwright browser smoke tests; ESLint with Prettier (Frontend Design FTC-09 … FTC-11) | Validate placeholder behavior, outage resilience and 360/1280 layouts. |
| Production hosting (context only) | Microsoft Azure — decided in ADR-001; specified in SPEC-002 | Not built in SPEC-001. Keep choices compatible: Azure Database for PostgreSQL Flexible Server supports PostgreSQL 18, App Service on Linux offers .NET 10 (LTS), and Static Web Apps proxies a linked API only under `/api`. |

**Version policy:** lock SDK/toolchain versions in tracked manifests (`global.json`, frontend lockfile, image major/digest as appropriate); use current security patches. Do not infer precise packages from this draft until version compatibility is checked.

## 3. Architecture

```text
Desktop/mobile browser
        |
        v
React + Vite (local browser shell)
        | optional, read-only health request
        v
ASP.NET Core API (localhost)
        |  /api/health/live : process liveness only
        |  /api/health/ready: DB dependency check
        v
EF Core DbContext / database health checker
        |
        v
PostgreSQL container (named persistent volume)
```

For local development, bind DB and API to loopback when feasible. The Vite proxy should forward a same-origin path to the API, so frontend status checks do not require a wide-open CORS policy. No reverse proxy, TLS, router forwarding, or production networking is in SPEC-001.

### Backend responsibilities

- API process hosts `GET /api/health/live` and `GET /api/health/ready` only (plus non-sensitive development diagnostics if necessary).
- Liveness does **not** depend on the database; return 200 with a minimal JSON status while HTTP server runs.
- Readiness checks database connectivity, returns 200 when ready, 503 on failure. Do not expose raw database errors, hostnames, server/version metadata, or connection strings in the response.
- Logs may include correlation ID and bounded exception classification; redact sensitive values.
- Database schema changes occur through an explicit migration command, **not** destructive startup initialization.

### Frontend responsibilities

- Render the approved Family Memories visual language at 360 and 1280 CSS px; include navigation/placeholders for Timeline, Albums, and Family, visibly labeled *Coming soon* or disabled.
- Optionally display API status using a read-only request; network failure must not prevent shell rendering.
- Do not simulate successful uploads, invitations, registration, or mutations. No family photographs or real personal information in fixtures.

## 4. Proposed repository structure

```text
family-memories/
├── README.md
├── AGENTS.md                          # optional Codex guidance
├── .gitignore
├── .gitattributes                     # proposed: LF line endings for all text files
├── .editorconfig
├── global.json                        # pin .NET SDK, if using .NET
├── FamilyMemories.sln
├── src/
│   ├── backend/
│   │   ├── FamilyMemories.Domain/          # Clean Architecture layers (Backend Design ARC-03)
│   │   ├── FamilyMemories.Application/
│   │   ├── FamilyMemories.Infrastructure/  # DbContext, migrations
│   │   └── FamilyMemories.Api/
│   └── frontend/                       # React + TypeScript; internal structure: Frontend Design §14
├── tests/
│   ├── backend/FamilyMemories.UnitTests/
│   ├── backend/FamilyMemories.IntegrationTests/
│   └── frontend/                      # not used: frontend tests live in src/frontend (Frontend Design §14)
├── infra/
│   └── compose.dev.yml                # database only; durable volume
├── scripts/
│   └── verify.sh                      # single local entry point (WSL2, OQ-003); no verify.ps1
├── .github/workflows/ci.yml
└── docs/
    ├── SDD-DOCUMENT-REGISTER.md        # SDD document inventory and status
    ├── product/requirements.md
    ├── architecture/                   # backend, frontend and technical design
    ├── adr/
    └── specs/
        └── 001-project-foundation/
            ├── spec.md                 # approved behavioral requirements
            ├── plan.md                 # this document
            ├── tasks.md
            └── checklists/requirements.md
```

The structure is illustrative until compared with the existing technical designs. Keep the number of projects minimal for this increment; do not add domain services, message queues, Redis, media services or object storage merely in anticipation of future specs.

## 5. Observable endpoints and failure modes

| Method / route | Normal response | Dependency unavailable | Behavior |
|---|---|---|---|
| `GET /api/health/live` | HTTP 200, `{ "status": "healthy" }` | Still HTTP 200 if API itself serves HTTP | Checks process only |
| `GET /api/health/ready` | HTTP 200, `{ "status": "healthy" }` | HTTP 503, `{ "status": "unhealthy" }` | Requires successful database check |

Responses must be small, machine-readable, and constant-shape. All payloads must exclude credentials, hostnames, connection strings, stack traces, database names, and internal topology. Avoid exposing detailed exception messages through frontend status widgets.

## 6. Database and configuration lifecycle

1. Provide `infra/compose.dev.yml` with a PostgreSQL instance, health check and named persistent data volume. Use non-production sample credentials only in local examples. Never commit actual personal secrets.
2. Commit a sample env file and a local env loading convention (`.env.example` / environment variables / .NET user secrets), but ignore `.env` and personal configs. Never commit family data.
3. Start DB via the documented Compose command and wait for readiness.
4. Apply baseline EF Core migration explicitly, e.g. a documented `dotnet ef database update` command with the correct startup and migrations projects; the first run creates schema history, later runs are no-ops.
5. Restart API and DB **without deleting the volume**; migration history persists. Distinguish normal shutdown from an explicitly destructive data reset.
6. Missing required values produce non-sensitive, actionable diagnostics and non-zero failure, not a silent invalid configuration.

The initial migration should be **minimal**: no future family, identity, photo, album or membership tables until the relevant specification is approved.

## 7. Local developer workflow (target state)

The README will list exact prerequisites and versions for the supported development environment, **Windows 11 with WSL2 and Ubuntu 24.04 LTS** (OQ-003): the .NET 10 SDK and Node 24 installed inside Ubuntu, and Docker available in the Ubuntu shell (OQ-004). The repository is cloned inside the WSL file system (for example `~/src/family-memories`), not under `/mnt/c`, so file watching and hot reload are fast and line endings stay LF. It then provides tested commands equivalent to:

```bash
# in the Ubuntu (WSL2) shell, from repository root
docker compose -f infra/compose.dev.yml up -d
# apply baseline DB migration using documented dotnet ef command
dotnet run --project src/backend/FamilyMemories.Api
# in a second terminal
cd src/frontend && npm ci && npm run dev
```

Ports/URLs are provisional until implementation; suggested loopback defaults: UI `http://localhost:5173`, API `http://localhost:5080`, database `127.0.0.1:5432`. Validate that ports do not conflict with prior design. Document how to inspect service health, stop containers **without `-v`**, diagnose missing Docker/SDK/Node, and run `scripts/verify.sh`.

## 8. Test design and requirement traceability

| Acceptance test | Planned evidence / automation | Key requirement IDs |
|---|---|---|
| AT-001 | Clean-clone quick-start walkthrough on supported OS; check UI/API URLs | FR-001, FR-002, NFR-005 |
| AT-002 | API integration tests: live=200, ready=200 with DB available | FR-003, FR-004 |
| AT-003 | Stop DB only; assert ready=503 while live=200; restore DB afterward | FR-003, FR-004, NFR-006 |
| AT-004 | Assert health/error payloads and logs do not contain secrets or infra details | FR-005, FR-011, NFR-004 |
| AT-005 | Apply migration twice; verify migration history and persistent state across restart | FR-007, FR-008 |
| AT-006 | `git ls-files` review + secret detection; no personal media/secret fixtures | FR-006, NFR-001 |
| AT-007 | Playwright desktop 1280px + mobile 360px; assert shell visible and zero horizontal overflow (plus a 768px tablet check, Frontend Design TST-05) | FR-009, NFR-003 |
| AT-008 | Test placeholder labels/disabled actions; no simulated writes | FR-010 |
| AT-009 | Backend-off browser test; shell stays visible and shows safe status | FR-011 |
| AT-010 | Backend build/test/format, frontend lint/typecheck/test/build, browser smoke, CI failure injection | FR-012, FR-013 |
| AT-011 | Docs review: no public exposure or port-forwarding required; Azure deployment (SPEC-002) clearly future work | FR-014, NFR-002 |

For integration tests, use a disposable test database or container and isolate test state. Avoid relying on any maintainer's real data, production server or secrets.

## 9. CI quality gate

Trigger GitHub Actions on pull requests to the primary branch. At minimum:

- Check out code, restore pinned .NET and Node dependencies.
- Build and test .NET projects; enforce chosen formatting rules.
- `npm ci`, lint (ESLint), format check (Prettier), typecheck, test and build frontend, on the pinned Node 24.
- Provision an ephemeral test PostgreSQL service for readiness and migration integration tests; do not use a developer's credentials.
- Run responsive browser tests at 360px and 1280px, or ensure a CI job executes them as part of acceptance.
- A failed test/build step fails the workflow. Capture meaningful non-sensitive logs.

Provide one documented local verification entry point. If CI runs separate jobs, list the exact commands that correspond to the local gate.

## 10. Delivery slices (input to future `tasks.md`)

1. **Repository and toolchains:** structure, pinned runtimes, ignores and basic docs.
2. **Local database:** Compose, safe config, migration baseline, persistence.
3. **Backend service:** health endpoints, dependency failure behavior, tests.
4. **Responsive frontend:** shell, placeholders, optional safe health status and browser tests.
5. **Verification and CI:** local quality script, GitHub Actions, clean-start walkthrough, final spec traceability.

These are planning slices, **not executable tasks**. Generate `tasks.md` only after the plan has been reviewed and its open decisions closed.

## 11. Risks, mitigations and open decisions

| ID | Risk / pending decision | Proposed mitigation / approval required |
|---|---|---|
| OQ-001 | Existing Milestone 1 TDD may include authentication or family management | **Resolved 2026-11-29** in the approved [Technical Design](../../architecture/technical-design.md) (DES-004 v1.0.0, issue #5): the original TDD was not recovered and is replaced; Milestone 1 is exactly SPEC-001 §8, with authentication and family management in M3; no discrepancy and no additional specification (Technical Design Section 6). |
| OQ-002 | .NET, database, data access, styling may conflict with earlier designs | **Backend part resolved 2026-11-27** in the Backend Design (.NET 10, PostgreSQL 18, EF Core 10 migrations, Clean Architecture). Styling: **decided 2026-11-29** in the approved Frontend Design (v1.0.0, issue #4): Tailwind CSS 4 with shadcn/ui (Frontend Design OQ-F02, resolved). |
| OQ-003 | Primary developer OS not designated | **Resolved 2026-11-29 (issue #6):** Windows 11 with WSL2, Ubuntu 24.04 LTS (section 2). Validate the clean checkout and tool prerequisites there. |
| OQ-004 | Container vs native local DB undecided | **Resolved 2026-11-29 (issue #6):** PostgreSQL 18 in Docker Compose with a named volume; API and frontend with the native toolchains inside WSL2 (section 2). |
| OQ-005 | CI provider unconfirmed | **Resolved 2026-11-29 (issue #6):** GitHub Actions on Ubuntu runners (section 2). |
| R-001 | API reports ready while DB unavailable | Readiness integration test with DB stopped; process-only liveness. |
| R-002 | Commit of secrets or private photos | `.gitignore`, examples only, secret scan and fixture audit. |
| R-003 | CI passes while clean-machine startup fails | Run separate documented clean-checkout acceptance on supported OS. |
| R-004 | Overengineering foundation with future product modules | Defer domain model, authorization and object storage to subsequent specs. |
| R-005 | Local foundation choices that do not carry over to Azure (ADR-001) | SPEC-002 OQ-209 is resolved: health routes are `/api/health/*` (SPEC-001 v1.2.0), and the Vite dev proxy forwards `/api`; read all configuration from environment variables so App Service settings and Key Vault references work unchanged; keep migrations as an explicit command that can run against Azure. |

### Approval gate for this plan

Before assigning `plan.md` status **Approved**, the maintainer should:

- [ ] Confirm existing Backend/Frontend Design and Milestone 1 TDD have been consulted.
- [ ] Ratify the technology and version choices or attach ADRs explaining deviations.
- [ ] Designate supported local development OS and exact reproducible commands. The OS is designated (Windows 11 with WSL2, Ubuntu 24.04 LTS; 2026-11-29, issue #6); the exact commands are still to be tested.
- [x] Approve the local container and CI approach. Approved 2026-11-29 (issue #6): PostgreSQL in Docker Compose with native toolchains, GitHub Actions.
- [ ] Confirm every FR/NFR and AT has test/design coverage without scope creep.

## 12. Definition of ready for implementation

`plan.md` is approved; dependencies and versions are pinned in the follow-on implementation; `tasks.md` includes scoped, verifiable tasks linked to FR/NFR and AT IDs; coding work starts on a dedicated feature branch or pull request. Do not treat plan approval as acceptance of implementation: all AT-001 through AT-011 must still be demonstrated.

## 13. References

- [`spec.md`](./spec.md) — SPEC-001 approved behavioral requirements.
- [Backend Design](../../architecture/backend-design.md) (approved v1.0.0), [Frontend Design](../../architecture/frontend-design.md) (approved v1.0.0) and [Technical Design](../../architecture/technical-design.md) (approved v1.0.0; replaces the unrecovered original TDD).
- Official .NET lifecycle: https://learn.microsoft.com/en-us/dotnet/core/releases-and-support
- Official PostgreSQL release policy: https://www.postgresql.org/support/versioning/
