# SPEC-001 — Technical Implementation Plan

> **Project:** Family Memories  
> **Milestone:** 1 — Project Foundation & Local Development  
> **Source of truth:** [`spec.md`](./spec.md) — SPEC-001 v1.2.0, approved by the project maintainer on 2026-11-27 (PR #35)  
> **Version:** 1.1.0  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-11-29 (stated in session, issue #9); Gate B exit. v1.1.0 changes only the development OS (ADR-002)  
> **Last updated:** 2026-12-10  
> **Planning rule:** Do not implement product features excluded by SPEC-001. Changes to observable requirements must be made in `spec.md` first.

## 1. Goal and boundaries

Deliver a reproducible, privacy-preserving developer foundation that supports a family-private web application in later specs. A clean checkout on one documented development OS must launch a responsive React shell, ASP.NET Core API, and local database, support repeatable database migrations, expose distinct liveness and readiness endpoints, and pass local and pull-request CI checks.

In scope: project layout, developer bootstrap, configuration, health checks, empty/baseline database migration, web shell, tests, CI, and README. Out of scope: auth, family membership, photo upload or storage, timeline, albums, notifications, production deployment, and real family data. In particular, **do not build unauthenticated write APIs**.

## 2. Technology decisions

Every row is **Decided** and cites the owning document and IDs where the decision is recorded (Technical Design OWN-02: the owner wins). Rows owned by this plan (development OS, local infrastructure, CI, version policy, ports; Technical Design OWN-01g) were decided under issues #6 and #9. Decisions ratified with this plan are marked Confirmed in their owners with the source `PLAN-001 (#9)`. A later change to any row needs an update of its owner first, or an ADR when the [ADR policy](../../adr/README.md) triggers apply.

| Area | Decision | Owner IDs / rationale |
|---|---|---|
| Repository | **Decided:** GitHub monorepo | One PR validates backend, frontend and infra together (issue #9). |
| Backend | **Decided:** ASP.NET Core on .NET 10 LTS | Supported until 2028-11-14. Backend Design STK-01, STK-02. |
| Backend style | **Decided:** Clean Architecture with four production projects (Domain, Application, Infrastructure, Api); Minimal APIs; Domain and Application empty in SPEC-001 | Backend Design ARC-01, ARC-02, ARC-03, ARC-06, ARC-07. Modules as folders (ARC-04) and no mediator library (ARC-05) stay Proposal until Milestone 3, which is the first milestone with modules and use cases. |
| Database | **Decided:** PostgreSQL 18 | GA on Azure Database for PostgreSQL Flexible Server. Backend Design STK-03. |
| Data layer | **Decided:** EF Core 10 with Npgsql; one `DbContext` in Infrastructure; migrations applied only by an explicit `dotnet ef` command; the baseline migration creates no product tables | Never at startup. Backend Design STK-05, STK-06, DAT-01, DAT-05 (local part), DAT-06. The Azure migration bundle is decided in SPEC-002 (OQ-206). |
| Configuration | **Decided:** .NET configuration system with environment-variable overrides; typed options validated at startup for presence and format only | Backend Design CFG-01, CFG-02, CFG-03; Technical Design ENV-04. See section 6 for the boundary between startup validation and readiness. |
| Logging and errors | **Decided:** structured `Microsoft.Extensions.Logging` with the W3C trace ID as correlation ID; only identifiers as "values that caused" an error; one exception handler that returns Problem Details and turns unknown exceptions into HTTP 500 with no details | Backend Design LOG-01, LOG-02, API-05, ERR-01, ERR-02 (single-handler part), ERR-03. Health endpoints keep their own minimal shape (section 5). |
| Code style | **Decided:** `.editorconfig` with `dotnet format --verify-no-changes`; rules without an analyzer are checked in review; IDE0100 disabled | Backend Design CON-01 … CON-10; Technical Design QA-07. |
| Frontend | **Decided:** React 19, TypeScript ~6.0 (strict), Vite 8, React Router 8, i18next with react-i18next, Node 24 | Responsive browser-first app, fast local developer feedback. [Frontend Design](../../architecture/frontend-design.md) FTC-01 … FTC-12, FTC-24. TypeScript 7 is not used because typescript-eslint does not support it yet. |
| Styling | **Decided:** Tailwind CSS 4 with shadcn/ui and Lucide icons; fonts self-hosted through Fontsource | Frontend Design FTC-05, FTC-06, FTC-24. Do not substitute a different design library or mockup; implement only the minimal shell described in Frontend Design Section 10. Libraries for later milestones (TanStack Query, Orval, forms, upload, viewer, virtual lists, MSW) are chosen but installed only in the milestone that needs them (FTC-23). |
| Local infrastructure | **Decided:** PostgreSQL 18 in Docker Compose with a named volume; the API and frontend run with the native .NET and Node toolchains on Windows; **Docker Desktop** | DB reproducibility and source-level debugging; no public router configuration. Docker is also required by Testcontainers. Decided by the maintainer on 2026-11-29 (OQ-004, issue #6; Docker Desktop, issue #9); moved from WSL2 to Windows by [ADR-002](../../adr/ADR-002-windows-native-development.md). Backend Design STK-08. |
| Development OS | **Decided:** native Windows 11; commands run in PowerShell 7, and `scripts/verify.sh` in Git Bash | Acceptance (AT-001, NFR-005) is verified on this one environment. The CI runner and App Service (ADR-001) are Linux, so CI is the check for case-sensitive paths; `.gitattributes` keeps line endings LF. WSL2, macOS and Linux are not verified. Decided by the maintainer on 2026-12-10 ([ADR-002](../../adr/ADR-002-windows-native-development.md)), replacing WSL2 (OQ-003, issue #6). |
| CI | **Decided:** GitHub Actions on Ubuntu runners; integration tests start PostgreSQL 18 through Testcontainers on the runner's Docker, with **no CI service container** | Pull-request checks without personal credentials; free standard runners for this public repository. Decided by the maintainer on 2026-11-29 (OQ-005, issue #6; database mechanism, issue #9). Technical Design ENV-02. This does not decide how code is deployed to Azure (SPEC-002 OQ-204). |
| Backend tests | **Decided:** xUnit v3 on Microsoft Testing Platform; `WebApplicationFactory`; Testcontainers with PostgreSQL 18, locally and in CI; Milestone 1 has only `FamilyMemories.IntegrationTests` | A test can stop and restart the database container, which automates AT-003 and AT-005. Backend Design STK-07, ARC-08; Technical Design QA-01. `FamilyMemories.UnitTests` is created with the first Domain or Application code (Milestone 3). |
| Frontend tests and checks | **Decided:** Vitest / Testing Library; Playwright browser smoke tests; ESLint with Prettier; a lint rule for hard-coded user-visible strings | Validate placeholder behavior, outage resilience and 360/1280 layouts. Frontend Design FTC-09 … FTC-11, TST-01 … TST-05. |
| Production hosting (context only) | Microsoft Azure — decided in ADR-001; specified in SPEC-002 | Not built in SPEC-001. Keep choices compatible: Azure Database for PostgreSQL Flexible Server supports PostgreSQL 18, App Service on Linux offers .NET 10 (LTS), and Static Web Apps proxies a linked API only under `/api`. |

### Version policy

The mechanism and the pin level are decided here (issue #9). The exact patch numbers are filled in when the toolchain is installed in Slice 1, from the releases current at that time, so this plan does not carry numbers that age before the first line of code.

| Tool | Pinned in | Pin level | Reason |
|---|---|---|---|
| .NET SDK | `global.json` at the repository root | Exact 10.0.1xx SDK version with `rollForward: latestPatch`; the same file sets `"test": { "runner": "Microsoft.Testing.Platform" }` | Security patches roll forward without a feature-band jump. The .NET 10 SDK needs the test runner setting to run xUnit v3 tests through `dotnet test` (xUnit documentation, Microsoft Testing Platform). |
| `dotnet-ef` | Local tool manifest `.config/dotnet-tools.json` | Same major and minor as EF Core 10 | `dotnet tool restore` gives every machine and CI the same tool; no undocumented global install (US-001). |
| Node | `.nvmrc` at the repository root, plus `engines.node: ">=24 <25"` in `src/frontend/package.json` | Major 24 | CI reads `.nvmrc` through `actions/setup-node` (`node-version-file`). Frontend Design FTC-12. |
| Package manager | npm with `package-lock.json`; installs with `npm ci` | Follows Node | Already used by the plan and FTC-12; no extra tool to install. |
| PostgreSQL image | `infra/compose.dev.yml` and the Testcontainers builder (`WithImage(...)`) | Exact minor tag of the default (Debian) image, for example `postgres:18.x`; never `postgres:18`, `latest` or `-alpine` | A floating tag makes CI differ from week to week. Alpine uses musl, whose collation can sort text differently, which matters for Vietnamese data later. Technical Design QA-06. |

The PostgreSQL tag appears in two files, so `scripts/verify.sh` checks that both use the same tag. Automated dependency updates (Dependabot or Renovate) are a follow-up, not part of Gate B.

## 3. Architecture

```text
Desktop/mobile browser
        |
        v
React + Vite (local browser shell, http://localhost:5173)
        | optional, read-only health request through the Vite /api proxy
        v
ASP.NET Core API (http://127.0.0.1:5080)
        |  /api/health/live : process liveness only
        |  /api/health/ready: DB dependency check
        v
EF Core DbContext / database health checker
        |
        v
PostgreSQL container (127.0.0.1:5432, named persistent volume)
```

For local development, the DB and the API bind to loopback (NFR-002). The Vite dev server proxies `/api` to the API, so the browser talks to one origin and no CORS policy is opened (Frontend Design INT-01; Technical Design SEC-06). No reverse proxy, TLS, router forwarding, or production networking is in SPEC-001.

### Backend responsibilities

- API process hosts `GET /api/health/live` and `GET /api/health/ready` only (plus non-sensitive development diagnostics if necessary).
- Both endpoints use the built-in ASP.NET Core health checks (`AddHealthChecks`, `MapHealthChecks`): liveness runs no dependency check, readiness runs the database check. The exact API is verified against the ASP.NET Core documentation in Slice 3.
- Liveness does **not** depend on the database; return 200 with a minimal JSON status while HTTP server runs.
- Readiness checks database connectivity, returns 200 when ready, 503 on failure. Do not expose raw database errors, hostnames, server/version metadata, or connection strings in the response.
- One exception handler returns Problem Details for unexpected errors, as HTTP 500 with no details (Backend Design API-05, ERR-02). Health responses keep the shape of section 5.
- Logs use structured templates with the W3C trace ID as correlation ID and bounded exception classification; they redact sensitive values and log only identifiers as error context (Backend Design LOG-01, LOG-02).
- Database schema changes occur through an explicit migration command, **not** destructive startup initialization.

### Frontend responsibilities

- Render the approved Family Memories visual language at 360 and 1280 CSS px; include navigation/placeholders for Timeline, Albums, and Family, disabled and labeled **"Sắp ra mắt"** from the translation resources (Frontend Design SHL-03).
- Do not render elements outside the Milestone 1 shell, such as search, notifications, upload or member lists (SHL-04).
- Optionally display API status using a read-only request to `GET /api/health/ready` (SHL-05); a network failure or a 503 must not prevent shell rendering.
- Do not simulate successful uploads, invitations, registration, or mutations. No family photographs or real personal information in fixtures.

## 4. Repository structure

```text
family-memories/
├── README.md
├── AGENTS.md                          # optional Codex guidance
├── .gitignore
├── .gitattributes                     # LF line endings for all text files
├── .editorconfig                      # C# style rules; IDE0100 disabled (Backend Design CON-10)
├── .nvmrc                             # Node major 24 (Frontend Design FTC-12)
├── .config/
│   └── dotnet-tools.json              # local dotnet-ef tool
├── global.json                        # .NET SDK pin and Microsoft Testing Platform runner
├── FamilyMemories.slnx                # .NET 10 default solution format; verified in Slice 1
├── src/
│   ├── backend/
│   │   ├── FamilyMemories.Domain/          # Clean Architecture layers (Backend Design ARC-03)
│   │   ├── FamilyMemories.Application/
│   │   ├── FamilyMemories.Infrastructure/  # DbContext, migrations
│   │   └── FamilyMemories.Api/
│   └── frontend/                       # React + TypeScript, tests included; internal structure: Frontend Design §14
├── tests/
│   └── backend/FamilyMemories.IntegrationTests/   # UnitTests from Milestone 3 (Backend Design ARC-08)
├── infra/
│   └── compose.dev.yml                # database only; durable volume
├── scripts/
│   └── verify.sh                      # single local entry point (Git Bash, ADR-002); no verify.ps1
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

The structure is reconciled with Backend Design Section 5 and Frontend Design Section 14. Keep the number of projects minimal for this increment; do not add domain services, message queues, Redis, media services or object storage merely in anticipation of future specs.

## 5. Observable endpoints and failure modes

| Method / route | Normal response | Dependency unavailable | Behavior |
|---|---|---|---|
| `GET /api/health/live` | HTTP 200, `{ "status": "healthy" }` | Still HTTP 200 if API itself serves HTTP | Checks process only |
| `GET /api/health/ready` | HTTP 200, `{ "status": "healthy" }` | HTTP 503, `{ "status": "unhealthy" }` | Requires successful database check |

Responses must be small, machine-readable, and constant-shape. All payloads must exclude credentials, hostnames, connection strings, stack traces, database names, and internal topology. Avoid exposing detailed exception messages through frontend status widgets.

## 6. Database and configuration lifecycle

1. Provide `infra/compose.dev.yml` with a PostgreSQL instance on the pinned image tag (section 2), bound to `127.0.0.1:5432`, with a health check and a named persistent data volume. Use non-production sample credentials only in local examples. Never commit actual personal secrets.
2. Commit a sample env file and a local env loading convention (`.env.example` / environment variables / .NET user secrets), but ignore `.env` and personal configs. Never commit family data.
3. Start DB via the documented Compose command and wait for readiness.
4. Restore the local tools (`dotnet tool restore`) and apply the baseline EF Core migration explicitly with a documented `dotnet ef database update` command with the correct startup and migrations projects; the first run creates schema history, later runs are no-ops.
5. Restart API and DB **without deleting the volume**; migration history persists. Distinguish normal shutdown from an explicitly destructive data reset.
6. Missing required values produce non-sensitive, actionable diagnostics and non-zero failure, not a silent invalid configuration.

**Startup validation versus readiness.** Startup validation (Backend Design CFG-02) checks that required values are **present and well formed**; it never connects to the database. The two failures are different:

| Situation | Kind of failure | Correct behavior | Requirement |
|---|---|---|---|
| The connection string is missing or malformed | Configuration error | The API does not start and prints an actionable message without the secret | US-003 scenario 4, CFG-02 |
| The connection string is valid but PostgreSQL is down | Dependency temporarily unavailable | The API keeps running; live returns 200, ready returns 503 | FR-004, AT-003, NFR-006 |

A connectivity check at startup would make AT-003 impossible to pass.

The initial migration should be **minimal**: no future family, identity, photo, album or membership tables until the relevant specification is approved (Backend Design DAT-06).

## 7. Local developer workflow (target state)

The README will list exact prerequisites and versions for the supported development environment, **native Windows 11** ([ADR-002](../../adr/ADR-002-windows-native-development.md)): PowerShell 7, the .NET 10 SDK, Node 24, Docker Desktop (OQ-004) and Git for Windows. It then provides tested commands equivalent to:

```powershell
# in PowerShell 7, from repository root
docker compose -f infra/compose.dev.yml up -d
dotnet tool restore
# apply baseline DB migration using the documented dotnet ef command
dotnet run --project src/backend/FamilyMemories.Api
# in a second terminal
cd src/frontend && npm ci && npm run dev
```

These are the **target** commands designated for Gate B. Proving that they work from a clean checkout is the evidence of AT-001 (issue #16), because no project file exists before Slice 1.

Local addresses (decided, issue #9):

| Service | Address | Notes |
|---|---|---|
| Frontend (Vite) | `http://localhost:5173` | `strictPort: true`, so a busy port fails with an error instead of moving silently to another port and breaking the documented address (US-001 scenario 1) |
| API | `http://127.0.0.1:5080` | Fixed in `launchSettings.json`; HTTP only on loopback, because HTTPS is provided by Azure Static Web Apps (SPEC-002) |
| PostgreSQL | `127.0.0.1:5432` | Can be overridden in `.env` if the port is taken; Testcontainers uses random ports and never conflicts |

Document how to inspect service health, stop containers **without `-v`**, diagnose missing Docker/SDK/Node, and run `scripts/verify.sh`.

## 8. Test design and requirement traceability

| Acceptance test | Planned evidence / automation | Key requirement IDs |
|---|---|---|
| AT-001 | Clean-clone quick-start walkthrough on supported OS; check UI/API URLs | FR-001, FR-002, NFR-005 |
| AT-002 | API integration tests (`WebApplicationFactory`, Testcontainers): live=200, ready=200 with DB available | FR-003, FR-004 |
| AT-003 | Integration test stops the Testcontainers database only; asserts ready=503 while live=200; restarts DB afterward | FR-003, FR-004, NFR-006 |
| AT-004 | Assert health/error payloads and logs do not contain secrets or infra details | FR-005, FR-011, NFR-004 |
| AT-005 | Apply migration twice; stop and start the same container and verify migration history and persistent state | FR-007, FR-008 |
| AT-006 | `git ls-files` review + secret detection; no personal media/secret fixtures | FR-006, NFR-001 |
| AT-007 | Playwright desktop 1280px + mobile 360px; assert shell visible and zero horizontal overflow (plus a 768px tablet check, Frontend Design TST-05) | FR-009, NFR-003 |
| AT-008 | Test placeholder labels/disabled actions; no simulated writes | FR-010 |
| AT-009 | Backend-off browser test; shell stays visible and shows safe status | FR-011 |
| AT-010 | Backend build/test/format, frontend lint/typecheck/test/build, browser smoke, image tag check, CI failure injection | FR-012, FR-013 |
| AT-011 | Docs review: no public exposure or port-forwarding required; Azure deployment (SPEC-002) clearly future work | FR-014, NFR-002 |

For integration tests, use a disposable test database or container and isolate test state. Avoid relying on any maintainer's real data, production server or secrets.

## 9. CI quality gate

Trigger GitHub Actions on pull requests to the primary branch. At minimum:

- Check out code; set up the .NET SDK from `global.json` and Node from `.nvmrc`; `dotnet tool restore`.
- Build and test .NET projects; `dotnet format --verify-no-changes`.
- `npm ci`, lint (ESLint), format check (Prettier), typecheck, test and build frontend, on the pinned Node 24.
- Integration tests start an ephemeral PostgreSQL 18 through Testcontainers on the runner's Docker (no service container) for readiness and migration tests; do not use a developer's credentials.
- Check that `infra/compose.dev.yml` and the Testcontainers builder use the same PostgreSQL image tag.
- Run responsive browser tests at 360px and 1280px, or ensure a CI job executes them as part of acceptance.
- A failed test/build step fails the workflow. Capture meaningful non-sensitive logs.

Provide one documented local verification entry point, `scripts/verify.sh`, that runs the same checks (Technical Design QA-03). If CI runs separate jobs, list the exact commands that correspond to the local gate.

## 10. Delivery slices (input to future `tasks.md`)

1. **Repository and toolchains:** structure, pinned runtimes, ignores and basic docs.
2. **Local database:** Compose, safe config, migration baseline, persistence.
3. **Backend service:** health endpoints, dependency failure behavior, tests.
4. **Responsive frontend:** shell, placeholders, optional safe health status and browser tests.
5. **Verification and CI:** local quality script, GitHub Actions, clean-start walkthrough, final spec traceability.

These are planning slices, **not executable tasks**. Generate `tasks.md` from this approved plan in issue #10.

## 11. Risks, mitigations and open decisions

| ID | Risk / pending decision | Proposed mitigation / approval required |
|---|---|---|
| OQ-001 | Existing Milestone 1 TDD may include authentication or family management | **Resolved 2026-11-29** in the approved [Technical Design](../../architecture/technical-design.md) (DES-004 v1.0.0, issue #5): the original TDD was not recovered and is replaced; Milestone 1 is exactly SPEC-001 §8, with authentication and family management in M3; no discrepancy and no additional specification (Technical Design Section 6). |
| OQ-002 | .NET, database, data access, styling may conflict with earlier designs | **Backend part resolved 2026-11-27** in the Backend Design (.NET 10, PostgreSQL 18, EF Core 10 migrations, Clean Architecture). Styling: **decided 2026-11-29** in the approved Frontend Design (v1.0.0, issue #4): Tailwind CSS 4 with shadcn/ui (Frontend Design OQ-F02, resolved). |
| OQ-003 | Primary developer OS not designated | **Resolved 2026-11-29 (issue #6):** Windows 11 with WSL2, Ubuntu 24.04 LTS. **Superseded 2026-12-10 by [ADR-002](../../adr/ADR-002-windows-native-development.md):** native Windows 11 (section 2). Validate the clean checkout and tool prerequisites there. |
| OQ-004 | Container vs native local DB undecided | **Resolved 2026-11-29 (issue #6):** PostgreSQL 18 in Docker Compose with a named volume; API and frontend with the native toolchains, on Windows since ADR-002 (section 2). |
| OQ-005 | CI provider unconfirmed | **Resolved 2026-11-29 (issue #6):** GitHub Actions on Ubuntu runners (section 2). |
| R-001 | API reports ready while DB unavailable | Readiness integration test with DB stopped; process-only liveness. |
| R-002 | Commit of secrets or private photos | `.gitignore`, examples only, secret scan and fixture audit. |
| R-003 | CI passes while clean-machine startup fails | Run separate documented clean-checkout acceptance on supported OS. |
| R-004 | Overengineering foundation with future product modules | Defer domain model, authorization and object storage to subsequent specs. |
| R-005 | Local foundation choices that do not carry over to Azure (ADR-001) | SPEC-002 OQ-209 is resolved: health routes are `/api/health/*` (SPEC-001 v1.2.0), and the Vite dev proxy forwards `/api`; read all configuration from environment variables so App Service settings and Key Vault references work unchanged; keep migrations as an explicit command that can run against Azure. |
| R-006 | A style tool contradicts the coding standards (IDE0100 flags `== true`) or cannot check a rule (line length, `== false`) | Disable IDE0100 in `.editorconfig`; check the remaining rules in review (Backend Design CON-10). Verify the analyzer list in Slice 1. |
| R-007 | The PostgreSQL image tag drifts between Compose and Testcontainers | `scripts/verify.sh` and CI fail when the two tags differ (section 9). |

### Decisions deferred to later milestones

These proposals are not needed by Milestone 1 and stay **Proposal** in their owners; each is decided by the milestone that first needs it.

| Decision | Owner | Decided in |
|---|---|---|
| Modules as folders inside each layer; no mediator library | Backend Design ARC-04, ARC-05 | Milestone 3 |
| Module schemas, UUID v7 identifiers, UTC timestamps | Backend Design DAT-02 … DAT-04 | Milestone 3 |
| Domain exception base classes | Backend Design ERR-02 (base-class part) | Milestone 3 |
| How the UI shows Problem Details | Frontend Design INT-04 (mechanism) | Milestone 3 |
| ESLint enforcement of feature boundaries | Frontend Design STR-06 (enforcement) | When the rule is broken |
| EF Core migration bundle for Azure | Backend Design DAT-05 (bundle) | SPEC-002 (OQ-206, issue #25) |

### Approval gate for this plan

Before assigning `plan.md` status **Approved**, the maintainer should:

- [x] Confirm existing Backend/Frontend Design and Milestone 1 TDD have been consulted. Every row of section 2 cites its owner IDs; the original TDD is replaced by the approved Technical Design (OQ-001); reconciliation attested in the SPEC-001 checklist, criterion 7 (issue #7).
- [x] Ratify the technology and version choices or attach ADRs explaining deviations. Ratified by the maintainer in session on 2026-11-29 in seven groups (issue #9) and recorded as Confirmed in the owners; no deviation from an approved decision, so no ADR is needed (ADR policy, trigger ADR-T1).
- [x] Designate supported local development OS and exact reproducible commands. The OS is designated (Windows 11 with WSL2, Ubuntu 24.04 LTS; 2026-11-29, issue #6; replaced by native Windows 11 in ADR-002, 2026-12-10); the target commands and addresses are designated in section 7 (issue #9). Proving the commands from a clean checkout is AT-001 evidence (issue #16).
- [x] Approve the local container and CI approach. Approved 2026-11-29 (issue #6): PostgreSQL in Docker Compose with native toolchains, GitHub Actions; database in CI through Testcontainers (issue #9).
- [x] Confirm every FR/NFR and AT has test/design coverage without scope creep. Section 8 lists AT-001 … AT-011 with the FR/NFR IDs of SPEC-001 §9; every FR-001 … FR-014 and NFR-001 … NFR-006 appears; no row adds behavior beyond SPEC-001 §8.

## 12. Definition of ready for implementation

`plan.md` is approved; dependencies and versions are pinned in the follow-on implementation; `tasks.md` includes scoped, verifiable tasks linked to FR/NFR and AT IDs; coding work starts on a dedicated feature branch or pull request. Do not treat plan approval as acceptance of implementation: all AT-001 through AT-011 must still be demonstrated.

## 13. References

- [`spec.md`](./spec.md) — SPEC-001 approved behavioral requirements.
- [Backend Design](../../architecture/backend-design.md) (approved v1.0.0; v1.1.0 confirms the proposals ratified here), [Frontend Design](../../architecture/frontend-design.md) (approved v1.0.0; v1.1.0) and [Technical Design](../../architecture/technical-design.md) (approved v1.0.0; v1.2.0; replaces the unrecovered original TDD).
- [ADR policy](../../adr/README.md) (ADR-000).
- Official .NET lifecycle: https://learn.microsoft.com/en-us/dotnet/core/releases-and-support
- Official PostgreSQL release policy: https://www.postgresql.org/support/versioning/
- xUnit.net v3 and Microsoft Testing Platform: https://xunit.net/docs/getting-started/v3/microsoft-testing-platform

## 14. Change history

| Date | Version | Change |
|---|---|---|
| 2026-11-11 … 2026-11-29 | 0.1 | Planning draft; path fixes (issue #1), backend rows (issue #3), frontend rows (issue #4), OQ-001 (issue #5), development OS, local infrastructure and CI (issue #6). Details are in the SDD Document Register, SDD-003. |
| 2026-11-29 | 0.2 | Every technology choice ratified by the maintainer in seven groups (issue #9): backend structure, backend tests (xUnit v3, Testcontainers locally and in CI), data and configuration (startup validation versus readiness), logging, errors and code style, frontend shell, version policy, ports and repository structure. Section 2 rewritten with owner IDs; sections 3, 4, 6, 7, 8, 9 and 11 updated; deferred decisions listed; approval gate completed. |
| 2026-11-29 | 1.0.0 | Approved by the maintainer in session ("duyệt") after review of draft v0.2. No content change from the draft apart from the status and the section 10 sentence on `tasks.md`. Gate B complete. |
| 2026-12-10 | 1.1.0 | Development OS changed from WSL2 to native Windows 11 by the maintainer ([ADR-002](../../adr/ADR-002-windows-native-development.md)): sections 2, 4, 7 and 11. No other decision changes; CI stays on Ubuntu. |
