# SPEC-001 — Implementation Tasks

> **Project:** Family Memories  
> **Milestone:** 1 — Project Foundation & Local Development  
> **Source:** [`plan.md`](./plan.md) v1.1.0 (approved 2026-11-29, issue #9; ADR-002) and [`spec.md`](./spec.md) v1.2.0  
> **Version:** 1.0.1  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-11-29 (stated in session, issue #10); Gate C exit  
> **Last updated:** 2026-12-10

## 1. How to use this document

This file **defines** the tasks of SPEC-001. It does not track progress: the status of each task is the checklist of
its slice issue (#11 … #15, and #16 for acceptance), ticked when the slice pull request merges.

**Task format.** Every task has an ID, a slice and issue, dependencies, the files it may touch, short steps, a
**Done when** check that a command can prove, and traces to SPEC-001 requirements (FR, NFR, AT), plan sections and
design IDs. `[P]` marks a task that may run in parallel with the other `[P]` tasks of the same slice; no two `[P]`
tasks of a slice depend on each other.

**Rules (maintainer decisions, issue #10):**

1. **IDs** are `T-<slice><nn>` (T-101 is Slice 1). IDs are never renumbered or reused; a new task takes the next free
   number of its slice.
2. **Size:** one purpose, one agent session, about one commit, usually five files or fewer, ending in a command that
   proves it. A task whose Done when cannot be written as a command is split.
3. **Test first** for behavior: a test task comes first, is run, and must **fail for the expected reason** (for
   example HTTP 404 because the endpoint does not exist yet, not a compile error); the implementation task depends on
   it and makes it pass. Setup tasks have no test-first step, because their Done when is already a command.
4. **Documentation checks** ("verified in Slice N" in the plan) are tasks too; their result is recorded in the file
   they configure (a comment) or in the pull request description, never only in someone's head.
5. **One issue and one pull request per slice.** A slice pull request larger than about 600 changed lines, not
   counting lockfiles and generated migrations, may be split by task groups.
6. **Changes during Gate D:** adding a task within the plan's scope, or fixing a typo or a path, needs only a row in
   Section 10. Removing a task, or changing its Done when or Traces, needs the maintainer's agreement. A change that
   affects a plan decision is made in the plan, its owning document or an ADR first (SPEC-001 §13; Technical Design
   OWN-02).
7. **Scope:** no task builds anything SPEC-001 §8 excludes (authentication, families, invitations, media, albums,
   timeline, notifications, Azure provisioning or deployment). No endpoint other than the two health endpoints.

All commands run in PowerShell 7 on Windows from the repository root, and `scripts/*.sh` in Git Bash, unless a step says
otherwise (plan §7, ADR-002).

## 2. Slice overview

| Slice | Issue | Tasks | Depends on | Outcome |
|---|---|---|---|---|
| 1 — Repository and toolchains | #11 | T-101 … T-107 | — | Pinned toolchains, backend solution, frontend scaffold, style checks, README skeleton |
| 2 — Local database | #12 | T-201 … T-207 | Slice 1 | Compose database, test fixtures, validated configuration, baseline migration |
| 3 — Backend service | #13 | T-301 … T-308 | Slice 2 | Health endpoints, error handling, logging |
| 4 — Responsive frontend | #14 | T-401 … T-408 | Slice 1 (Slice 3 only for the manual check in T-408) | Shell, placeholders, API status, browser tests |
| 5 — Verification and CI | #15 | T-501 … T-505 | Slices 1 … 4 | `scripts/verify.sh`, GitHub Actions, failure injection, README |
| Acceptance | #16 | T-601 … T-603 | Slices 1 … 5 | Clean-checkout walkthrough, `verification.md`, Definition of Done |

## 3. Slice 1 — Repository and toolchains (#11)

### T-101 — Look up and record the current toolchain versions

- **Slice / issue:** 1 / #11
- **Depends on:** —
- **Files:** none in the repository; the result goes into the slice pull request description.
- **Do:**
  1. From the official sources, find the current patch of the .NET 10 SDK (10.0.1xx band), EF Core 10 and
     `dotnet-ef`, `Npgsql.EntityFrameworkCore.PostgreSQL` 10.x, xUnit v3 (`xunit.v3`), `Testcontainers.PostgreSql`
     and `Testcontainers.XunitV3`, and the newest `postgres:18.x` tag of the default (Debian) image.
  2. Check that `dotnet new sln` on the .NET 10 SDK creates the `.slnx` format (plan §4).
  3. Record each version with its source link and date.
- **Done when:** the pull request description lists every version above with a source link, and states the `.slnx`
  result.
- **Traces:** NFR-005 · plan §2 (Version policy), §4 · Technical Design QA-06

### T-102 — Repository hygiene: ignore rules and line endings   [P]

- **Slice / issue:** 1 / #11
- **Depends on:** —
- **Files:** `.gitignore` (modify), `.gitattributes` (new)
- **Do:**
  1. Ignore `.env` and `.env.*` except `.env.example`, user secrets and local settings, `bin/`, `obj/`,
     `node_modules/`, `dist/`, test and Playwright output, IDE folders.
  2. Add `.gitattributes` with `* text=auto eol=lf` and binary rules for images.
- **Done when:** `git check-ignore .env src/frontend/node_modules src/frontend/dist` prints all three paths, and
  `git ls-files --eol | grep -v 'i/lf\|-text'` prints nothing.
- **Traces:** FR-006, NFR-001, AT-006 · plan §4, §6

### T-103 — Pin the toolchains

- **Slice / issue:** 1 / #11
- **Depends on:** T-101
- **Files:** `global.json` (new), `.config/dotnet-tools.json` (new), `.nvmrc` (new)
- **Do:**
  1. `global.json`: the SDK version from T-101 with `rollForward: latestPatch`, and
     `"test": { "runner": "Microsoft.Testing.Platform" }`.
  2. `dotnet new tool-manifest`, then `dotnet tool install dotnet-ef --version <T-101 version>`.
  3. `.nvmrc` with `24`.
- **Done when:** `dotnet --version` prints the pinned SDK band, `dotnet tool restore` succeeds and
  `dotnet ef --version` prints the pinned version, and `node --version` prints `v24.*`.
- **Traces:** NFR-005 · plan §2 (Version policy) · Backend Design STK-01 · Frontend Design FTC-12 · Technical Design QA-06

### T-104 — Backend solution skeleton

- **Slice / issue:** 1 / #11
- **Depends on:** T-103
- **Files:** `FamilyMemories.slnx` (new); `src/backend/FamilyMemories.Domain/`, `FamilyMemories.Application/`,
  `FamilyMemories.Infrastructure/`, `FamilyMemories.Api/` (new projects);
  `tests/backend/FamilyMemories.IntegrationTests/` (new project)
- **Do:**
  1. Create the solution and the four production projects targeting `net10.0` (Domain, Application and
     Infrastructure as class libraries, Api as an empty ASP.NET Core project with Minimal APIs).
  2. Add references by the dependency rule: Application → Domain; Infrastructure → Application; Api → Application and
     Infrastructure. Domain references nothing.
  3. Create `FamilyMemories.IntegrationTests` with xUnit v3 (`xunit.v3`), referencing Api and Infrastructure. Do not
     create `FamilyMemories.UnitTests` (Milestone 3).
  4. Remove template sample code (weather forecast, sample tests). Expose the Api entry point to tests
     (`public partial class Program`).
- **Done when:** `dotnet build FamilyMemories.slnx` succeeds with no warnings, and `dotnet list <project> reference`
  for each project matches step 2. (`dotnet test` is not yet run: Microsoft Testing Platform reports an error when
  zero tests exist, and the first test arrives in T-203.)
- **Traces:** FR-002 · plan §2, §4 · Backend Design ARC-01, ARC-02, ARC-03, ARC-06, ARC-07, ARC-08, STK-07

### T-105 — C# style rules and their check   [P]

- **Slice / issue:** 1 / #11
- **Depends on:** T-104
- **Files:** `.editorconfig` (new), `Directory.Build.props` (new)
- **Do:**
  1. Encode the C# standards that have an analyzer: 4-space indentation, braces always (IDE0011 as error), naming
     rules (IDE1006 as error: `_camelCase` private fields, `I` prefix, `ALL_UPPER_CASE` constants).
  2. Disable IDE0100 (remove redundant equality), because it contradicts the `== false` / `== true` rule. Confirm the
     rule IDs against the current .NET documentation and note the result in a comment.
  3. `Directory.Build.props`: `Nullable` enabled, `EnforceCodeStyleInBuild` true, `TreatWarningsAsErrors` true.
  4. Comment in `.editorconfig` that line length (120) and `== false` have no analyzer and are checked in review.
- **Done when:** `dotnet format --verify-no-changes` passes, and a temporary `if` without braces makes
  `dotnet build` fail (then removed).
- **Traces:** FR-012 · plan §2 (Code style), R-006 · Backend Design CON-01 … CON-10 · Technical Design QA-07

### T-106 — Frontend scaffold   [P]

- **Slice / issue:** 1 / #11
- **Depends on:** T-103
- **Files:** `src/frontend/` (new): `package.json`, `package-lock.json`, `index.html`, `vite.config.ts`,
  `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `eslint.config.js`, Prettier config;
  `src/frontend/src/main.tsx`, `src/frontend/src/app/App.tsx`
- **Do:**
  1. Create a Vite React TypeScript project with the versions of Frontend Design FTC-01 … FTC-03, strict mode, and the
     `@/` alias to `src/` (STR-14).
  2. `package.json`: `engines.node` `>=24 <25`; scripts `dev`, `build`, `lint`, `format:check`, `typecheck`, `test`,
     `e2e`.
  3. `vite.config.ts`: dev server on port 5173 with `strictPort: true`; proxy `/api` to `http://127.0.0.1:5080`.
  4. ESLint 10 with typescript-eslint and Prettier 3 (FTC-11). Remove template sample content.
- **Done when:** in `src/frontend`, `npm ci && npm run lint && npm run format:check && npm run typecheck &&
  npm run build` all succeed.
- **Traces:** FR-009, FR-012 · plan §2, §3, §7 · Frontend Design FTC-01 … FTC-03, FTC-11, FTC-12, STR-01, STR-14, INT-01

### T-107 — README skeleton with prerequisites   [P]

- **Slice / issue:** 1 / #11
- **Depends on:** T-103
- **Files:** `README.md` (modify)
- **Do:**
  1. Add a "Local development" part with the sections Prerequisites, Setup, Start, Stop, Test and Troubleshooting
     (FR-001). Later slices fill them in.
  2. Prerequisites: Windows 11 (ADR-002; WSL2 when this task was done), Docker Desktop, the .NET SDK and Node versions pinned in T-103.
- **Done when:** the six section headings exist, and the versions in Prerequisites match `global.json` and `.nvmrc`.
- **Traces:** FR-001, NFR-005, AT-001 · plan §7

## 4. Slice 2 — Local database (#12)

### T-201 — Local database in Docker Compose

- **Slice / issue:** 2 / #12
- **Depends on:** T-101
- **Files:** `infra/compose.dev.yml` (new), `.env.example` (new)
- **Do:**
  1. One PostgreSQL service on the exact tag from T-101, published on `127.0.0.1:${POSTGRES_PORT:-5432}`, with a
     `pg_isready` health check and a named volume.
  2. Credentials come from `.env`; `.env.example` holds placeholders only, with a comment that `.env` is never committed.
- **Done when:** with a `.env` copied from the example, `docker compose -f infra/compose.dev.yml up -d --wait` reports
  the service healthy; after `docker compose -f infra/compose.dev.yml down` (without `-v`) the named volume still
  exists in `docker volume ls`; `ss -ltn` shows the port bound to `127.0.0.1` only.
- **Traces:** FR-002, FR-006, FR-008, NFR-002 · plan §6, §7 · Backend Design STK-08 · Technical Design QA-06

### T-202 — Integration test fixtures

- **Slice / issue:** 2 / #12
- **Depends on:** T-104, T-201
- **Files:** `tests/backend/FamilyMemories.IntegrationTests/Infrastructure/` (new): database fixture, API factory
- **Do:**
  1. A Testcontainers PostgreSQL fixture with `WithImage(...)` set to the same tag as `infra/compose.dev.yml`.
  2. A `WebApplicationFactory<Program>` subclass that passes the container's connection string through configuration
     (Backend Design CFG-01).
  3. Two fixture scopes: a **shared** container for tests that keep the database running, and a **dedicated**
     container per test class for tests that stop or restart the database. xUnit v3 runs test classes in parallel,
     so stopping a shared container would break other tests.
- **Done when:** `dotnet build FamilyMemories.slnx` succeeds; the fixtures are used for the first time by T-203 and
  T-205.
- **Traces:** AT-002, AT-003, AT-005 · plan §2 (Backend tests), §8 · Backend Design STK-07 · Technical Design QA-05

### T-203 — Test: configuration validation at startup (test first)   [P]

- **Slice / issue:** 2 / #12
- **Depends on:** T-202
- **Files:** `tests/backend/FamilyMemories.IntegrationTests/Configuration/StartupValidationTests.cs` (new)
- **Do:**
  1. With no connection string configured, starting the API fails; the error names the missing setting and contains
     no secret value.
  2. With a well-formed connection string to a closed port (no database), the API **starts** (startup validation never
     connects; plan §6).
- **Done when:** `dotnet test` runs both tests and test 1 **fails** because no validation exists yet.
- **Traces:** FR-011, NFR-004, US-003 scenario 4 · plan §6 · Backend Design CFG-02

### T-204 — Typed, validated configuration and the database context

- **Slice / issue:** 2 / #12
- **Depends on:** T-203
- **Files:** `src/backend/FamilyMemories.Infrastructure/` (options class, `DbContext`, service registration extension),
  `src/backend/FamilyMemories.Api/Program.cs`
- **Do:**
  1. A typed options class for the database connection, validated at startup for presence and format only
     (`ValidateOnStart`); the failure message names the key and never the value.
  2. One empty `DbContext` with Npgsql, registered through an `AddInfrastructure` extension method (Backend Design
     CON-05 allows static classes for extension methods only).
  3. Local secrets through .NET user secrets or `.env`; nothing real in `appsettings*.json`.
- **Done when:** both tests of T-203 pass; `git grep -i password -- '*.json'` finds placeholders only.
- **Traces:** FR-006, FR-011, NFR-004 · plan §6 · Backend Design CFG-01, CFG-02, CFG-03, DAT-01, ERR-01

### T-205 — Test: baseline migration is repeatable and data survives a restart (test first)   [P]

- **Slice / issue:** 2 / #12
- **Depends on:** T-202
- **Files:** `tests/backend/FamilyMemories.IntegrationTests/Database/MigrationTests.cs` (new)
- **Do:**
  1. On a dedicated container, apply all migrations twice; the second run succeeds and changes nothing.
  2. The migration history records the baseline migration.
  3. Stop and start the same container (`StopAsync`, `StartAsync`); the history is still there.
- **Done when:** `dotnet test` runs the tests and they **fail** because no migration exists yet.
- **Traces:** FR-007, FR-008, AT-005 · plan §6, §8 · Backend Design DAT-05, DAT-06, STK-07

### T-206 — Baseline migration

- **Slice / issue:** 2 / #12
- **Depends on:** T-204, T-205
- **Files:** `src/backend/FamilyMemories.Infrastructure/Migrations/` (generated)
- **Do:**
  1. `dotnet ef migrations add Baseline` with Infrastructure as the migrations project and Api as the startup project.
  2. The migration creates no product tables (no family, identity, photo, album or membership table).
  3. Migrations are never applied at application startup.
- **Done when:** the T-205 tests pass, and against the Compose database `dotnet ef database update` succeeds twice in
  a row.
- **Traces:** FR-007, AT-005 · plan §6 · Backend Design STK-06, DAT-05, DAT-06

### T-207 — README: local database and configuration

- **Slice / issue:** 2 / #12
- **Depends on:** T-206
- **Files:** `README.md` (modify)
- **Do:**
  1. Setup: copy `.env.example` to `.env`, set user secrets, `dotnet tool restore`, start the database, apply the
     migration (the exact commands).
  2. Stop: `docker compose -f infra/compose.dev.yml down` keeps data. A separate **reset** paragraph shows
     `down -v` under a destructive-action warning.
  3. Troubleshooting: missing configuration value, database not healthy, port 5432 taken (`POSTGRES_PORT`).
- **Done when:** following the README commands from a fresh `.env` starts the database and applies the migration.
- **Traces:** FR-001, FR-007, FR-008, NFR-004 · plan §6, §7

## 5. Slice 3 — Backend service (#13)

### T-301 — Test: live and ready return 200 with a healthy database (test first)   [P]

- **Slice / issue:** 3 / #13
- **Depends on:** T-202
- **Files:** `tests/backend/FamilyMemories.IntegrationTests/Health/HealthyTests.cs` (new)
- **Do:** with the shared container, `GET /api/health/live` and `GET /api/health/ready` return HTTP 200 and the body
  `{ "status": "healthy" }`.
- **Done when:** `dotnet test` runs the tests and they **fail** with HTTP 404 (no endpoint yet).
- **Traces:** FR-003, FR-004, AT-002 · plan §5, §8

### T-302 — Test: ready returns 503 while live stays 200 when the database is down (test first)   [P]

- **Slice / issue:** 3 / #13
- **Depends on:** T-202
- **Files:** `tests/backend/FamilyMemories.IntegrationTests/Health/DatabaseDownTests.cs` (new)
- **Do:** on a dedicated container, check ready is 200; stop the container; ready returns HTTP 503 with
  `{ "status": "unhealthy" }` and live still returns 200; start the container again; ready returns 200.
- **Done when:** `dotnet test` runs the test and it **fails** with HTTP 404 (no endpoint yet).
- **Traces:** FR-003, FR-004, NFR-006, AT-003 · plan §5, §8, R-001

### T-303 — Test: health output and logs contain nothing sensitive (test first)   [P]

- **Slice / issue:** 3 / #13
- **Depends on:** T-202
- **Files:** `tests/backend/FamilyMemories.IntegrationTests/Health/NoSensitiveOutputTests.cs` (new)
- **Do:**
  1. For both endpoints, healthy and with the database down, the body contains none of: host, port, database name,
     user name, password, `Exception`, stack frames.
  2. Capture the logs written while the database is down; they contain no connection string or password, and each
     entry carries a trace ID.
- **Done when:** `dotnet test` runs the tests and they **fail** because the endpoints do not exist yet.
- **Traces:** FR-005, FR-011, NFR-004, AT-004 · plan §3, §5 · Backend Design LOG-01, LOG-02

### T-304 — Health endpoints

- **Slice / issue:** 3 / #13
- **Depends on:** T-204, T-301, T-302, T-303
- **Files:** `src/backend/FamilyMemories.Api/` (health registration and mapping),
  `src/backend/FamilyMemories.Api/FamilyMemories.Api.csproj` (health check package)
- **Do:**
  1. Confirm in the current ASP.NET Core documentation how `AddHealthChecks`, a `DbContext` check and
     `MapHealthChecks` with a predicate work on .NET 10; note the source in the pull request.
  2. `/api/health/live` runs no dependency check; `/api/health/ready` runs the database check.
  3. A response writer returns only `{ "status": "healthy" }` or `{ "status": "unhealthy" }` with status 200 or 503.
- **Done when:** the tests of T-301 and T-302 pass, and the body assertions of T-303 pass.
- **Traces:** FR-003, FR-004, FR-005, NFR-006, AT-002, AT-003, AT-004 · plan §3, §5 · Backend Design ARC-06, API-01 · Technical Design OPS-01

### T-305 — Test: an unexpected error returns HTTP 500 Problem Details without details (test first)   [P]

- **Slice / issue:** 3 / #13
- **Depends on:** T-202
- **Files:** `tests/backend/FamilyMemories.IntegrationTests/Errors/UnhandledExceptionTests.cs` (new)
- **Do:** in the test host only, map a test endpoint that throws; the response is HTTP 500,
  `application/problem+json`, with no exception message or stack trace. The production API gains no endpoint.
- **Done when:** `dotnet test` runs the test and it **fails** because no exception handler exists yet.
- **Traces:** FR-005, FR-011, AT-004 · plan §3 · Backend Design API-05, ERR-02

### T-306 — Exception handler and Problem Details

- **Slice / issue:** 3 / #13
- **Depends on:** T-305
- **Files:** `src/backend/FamilyMemories.Api/Program.cs`
- **Do:** `AddProblemDetails` and one exception handler; unknown exceptions become HTTP 500 with no details. Health
  responses keep their own shape.
- **Done when:** the T-305 test passes and the T-301 … T-303 tests still pass.
- **Traces:** FR-005, FR-011, AT-004 · plan §3 · Backend Design API-05, ERR-02

### T-307 — Structured logging with the trace ID

- **Slice / issue:** 3 / #13
- **Depends on:** T-303, T-304
- **Files:** `src/backend/FamilyMemories.Api/Program.cs`, `src/backend/FamilyMemories.Api/appsettings.json`
- **Do:** console logging with scopes so that each entry carries the W3C trace ID; a failed readiness check logs the
  exception type and identifiers only, never the connection string.
- **Done when:** the log assertions of T-303 pass.
- **Traces:** NFR-004, FR-011, AT-004 · plan §3 · Backend Design LOG-01, LOG-02, ERR-03

### T-308 — Local API address and manual health check

- **Slice / issue:** 3 / #13
- **Depends on:** T-304
- **Files:** `src/backend/FamilyMemories.Api/Properties/launchSettings.json`, `README.md` (modify)
- **Do:**
  1. One HTTP profile on `http://127.0.0.1:5080`; no HTTPS profile.
  2. README Start and Test sections: run the API, check health with `curl`.
- **Done when:** with the Compose database up, `dotnet run --project src/backend/FamilyMemories.Api` serves
  `curl -i http://127.0.0.1:5080/api/health/ready` with 200; after stopping the database the same call returns 503.
- **Traces:** FR-001, FR-002, NFR-002, AT-001 · plan §7

## 6. Slice 4 — Responsive frontend (#14)

### T-401 — Styling, fonts and UI components   [P]

- **Slice / issue:** 4 / #14
- **Depends on:** T-106
- **Files:** `src/frontend/src/styles/index.css`, `src/frontend/components.json`,
  `src/frontend/src/components/ui/` (button, sheet), `src/frontend/src/lib/utils.ts`, `src/frontend/package.json`
- **Do:**
  1. Tailwind CSS 4 with `@tailwindcss/vite`; the design tokens and breakpoints of Frontend Design Section 8 and STR-04.
  2. Self-hosted fonts through Fontsource with Vietnamese subsets (FTC-24).
  3. shadcn/ui initialized; add only Button and Sheet (FTC-06).
- **Done when:** `npm run build` succeeds, and the token values in `index.css` match Frontend Design Section 8.
- **Traces:** FR-009 · plan §2 (Styling) · Frontend Design FTC-05, FTC-06, FTC-24, STR-04, STR-10, VIS-04

### T-402 — Translations and the hard-coded string rule   [P]

- **Slice / issue:** 4 / #14
- **Depends on:** T-106
- **Files:** `src/frontend/src/i18n/index.ts`, `src/frontend/src/i18n/locales/vi/`, `src/frontend/eslint.config.js`,
  `src/frontend/package.json`
- **Do:**
  1. i18next with react-i18next; Vietnamese is the default locale.
  2. Confirm that `eslint-plugin-i18next` (rule `no-literal-string`) supports ESLint 10, and enable it for JSX text.
     If it does not, write a test with the same effect and record the decision in the pull request.
- **Done when:** a temporary hard-coded JSX string makes `npm run lint` (or the fallback test) fail, and removing it
  makes it pass.
- **Traces:** FR-009 · plan §2 (Frontend tests and checks) · Frontend Design FTC-08, TST-04, STR-09

### T-403 — Component and browser test tooling

- **Slice / issue:** 4 / #14
- **Depends on:** T-106
- **Files:** `src/frontend/vite.config.ts`, `src/frontend/src/test/setup.ts`, `src/frontend/playwright.config.ts`,
  `src/frontend/package.json`
- **Do:**
  1. Vitest with jsdom, Testing Library and jest-dom (FTC-09).
  2. Playwright projects at 360 px, 768 px and 1280 px; the web server is the Vite dev server (FTC-10, TST-05).
- **Done when:** `npm test -- --passWithNoTests` succeeds and `npx playwright test --list` lists the three projects.
- **Traces:** AT-007, AT-008, AT-009 · plan §8 · Frontend Design FTC-09, FTC-10, STR-08

### T-404 — Test: the shell at 360, 768 and 1280 px (test first)   [P]

- **Slice / issue:** 4 / #14
- **Depends on:** T-403
- **Files:** `src/frontend/e2e/shell-layout.spec.ts` (new)
- **Do:** in each project, the brand and the navigation are visible and the page has no horizontal overflow
  (`scrollWidth` not greater than `clientWidth`); at 768 px the mobile navigation pattern is shown (LAY-04).
- **Done when:** `npm run e2e` runs the tests and they **fail** because the shell does not exist yet.
- **Traces:** FR-009, NFR-003, AT-007 · plan §8 · Frontend Design SHL-01, SHL-02, TST-01, TST-05

### T-405 — Test: placeholders are disabled and nothing is simulated (test first)   [P]

- **Slice / issue:** 4 / #14
- **Depends on:** T-403
- **Files:** `src/frontend/src/components/layout/AppShell.test.tsx` (new)
- **Do:**
  1. Timeline, Albums and Family are disabled and labeled with the translation of "Sắp ra mắt".
  2. Activating them changes nothing and sends no request.
  3. No search, notification, upload, member list or other element outside the shell is rendered (SHL-04).
- **Done when:** `npm test` runs the tests and they **fail** because the shell does not exist yet.
- **Traces:** FR-010, AT-008, NFR-001 · plan §3 · Frontend Design SHL-03, SHL-04, SHL-06, TST-02

### T-406 — Test: the API status message and an unavailable backend (test first)   [P]

- **Slice / issue:** 4 / #14
- **Depends on:** T-403
- **Files:** `src/frontend/src/features/api-status/ApiStatus.test.tsx` (new), `src/frontend/e2e/backend-down.spec.ts`
  (new)
- **Do:**
  1. Component test with a mocked `fetch`: 200 shows an "available" message; 503 and a network error show a short safe
     message; the response body is never displayed.
  2. Browser test with no API running: the shell stays visible and shows the safe message.
- **Done when:** `npm test` and `npm run e2e` run the tests and they **fail** because the feature does not exist yet.
- **Traces:** FR-011, AT-009 · plan §3 · Frontend Design SHL-05, INT-01, TST-03

### T-407 — The application shell

- **Slice / issue:** 4 / #14
- **Depends on:** T-401, T-402, T-404, T-405
- **Files:** `src/frontend/src/components/layout/` (AppShell, Sidebar, BottomTabBar, MobileDrawer, `nav-items.ts`),
  `src/frontend/src/app/` (App, providers, router), `src/frontend/src/i18n/locales/vi/`
- **Do:** build one responsive shell from a single list of navigation items (STR-03): sidebar from 993 px, top bar,
  drawer and bottom tab bar below; placeholders disabled with "Sắp ra mắt"; nothing outside the Milestone 1 shell;
  no mockup photograph or real name.
- **Done when:** the T-404 and T-405 tests pass, and `npm run lint` passes.
- **Traces:** FR-009, FR-010, NFR-001, NFR-003, AT-007, AT-008 · plan §3 · Frontend Design SHL-01 … SHL-07, STR-03, STR-15

### T-408 — The API status feature and the HTTP module

- **Slice / issue:** 4 / #14
- **Depends on:** T-406, T-407
- **Files:** `src/frontend/src/api/http-client.ts` (new), `src/frontend/src/features/api-status/` (new)
- **Do:** `http-client.ts` is the only module that calls `fetch`, with relative `/api` paths; the status feature calls
  `GET /api/health/ready` once, read-only, and maps the result to translated messages.
- **Done when:** the T-406 tests pass; manually, with the API from Slice 3 running, the shell shows the "available"
  message through the Vite proxy.
- **Traces:** FR-011, AT-009 · plan §3 · Frontend Design SHL-05, INT-01, INT-02, INT-03, STR-11

## 7. Slice 5 — Verification and CI (#15)

### T-501 — The local verification script

- **Slice / issue:** 5 / #15
- **Depends on:** T-105, T-206, T-307, T-408
- **Files:** `scripts/verify.sh` (new)
- **Do:**
  1. Stages, each named in the output: toolchain restore (`dotnet tool restore`, `npm ci`); backend build, format
     check and tests; frontend lint, format check, typecheck, tests and build; browser tests; the PostgreSQL tag check
     (`infra/compose.dev.yml` against the Testcontainers fixture); a secret scan of the tracked files.
  2. Choose the secret scanner (for example gitleaks), confirm its current version and record the choice in the pull
     request for the maintainer.
  3. Stop at the first failure with a non-zero exit code and the stage name.
- **Done when:** `scripts/verify.sh` exits 0 on a clean tree; a temporarily broken test makes it exit non-zero and
  print the failing stage; a temporarily different image tag makes the tag check fail.
- **Traces:** FR-012, NFR-001, NFR-004, AT-006, AT-010 · plan §8, §9, R-007 · Technical Design QA-03, QA-04

### T-502 — The GitHub Actions workflow

- **Slice / issue:** 5 / #15
- **Depends on:** T-501
- **Files:** `.github/workflows/ci.yml` (new)
- **Do:**
  1. Trigger on pull requests to `main` **and** to `feature/**`, because slice pull requests target
     `feature/001-project-foundation`.
  2. Runner `ubuntu-24.04` (pinned); `actions/setup-dotnet` with `global-json-file`;
     `actions/setup-node` with `node-version-file: .nvmrc` and the npm cache; Playwright browsers installed.
  3. Jobs that map to the stages of `scripts/verify.sh`, with readable names; integration tests use Testcontainers on
     the runner's Docker (no service container); no repository secret is needed.
- **Done when:** the workflow runs green on the Slice 5 pull request.
- **Traces:** FR-013, AT-010 · plan §9 · Technical Design ENV-02, QA-04

### T-503 — Prove that CI fails on a broken test

- **Slice / issue:** 5 / #15
- **Depends on:** T-502
- **Files:** none kept; a temporary commit on the Slice 5 branch.
- **Do:** push a commit that breaks one backend test; CI fails and names the failing job and step; revert it and CI
  passes again.
- **Done when:** the pull request description links the failed run and the following green run.
- **Traces:** FR-013, AT-010 · plan §9

### T-504 — README completion

- **Slice / issue:** 5 / #15
- **Depends on:** T-502
- **Files:** `README.md` (modify)
- **Do:**
  1. Test section: `scripts/verify.sh` and the CI job each stage corresponds to.
  2. Troubleshooting: missing Docker, SDK or Node; port 5173 taken (`strictPort` error); which Bash runs `verify.sh` (Git
     Bash, not WSL).
  3. A "Development and production" paragraph: local development needs no public exposure or router port forwarding;
     production runs on Azure as specified in SPEC-002 and is not part of this milestone.
- **Done when:** the README covers every FR-001 item (prerequisites, setup, startup, shutdown, test,
  troubleshooting) and the AT-011 points.
- **Traces:** FR-001, FR-014, NFR-002, AT-011 · plan §7, §9

### T-505 — Require the CI check before merging (maintainer)

- **Slice / issue:** 5 / #15
- **Depends on:** T-502
- **Files:** none; GitHub repository settings.
- **Do:** the maintainer adds the CI jobs as required status checks for `feature/001-project-foundation` and `main`.
- **Done when:** a pull request with a failing check shows that merging is blocked.
- **Traces:** FR-013 · Technical Design QA-04

## 8. Acceptance (#16)

These tasks belong to the verification issue rather than a plan slice; they turn the slices into SPEC-001 evidence.

### T-601 — Clean-checkout walkthrough

- **Slice / issue:** Acceptance / #16
- **Depends on:** T-504
- **Files:** none; the result goes into `verification.md` (T-602).
- **Do:** in a fresh clone on native Windows 11, follow only the README: prerequisites, setup, start, open the
  frontend at `http://localhost:5173` and the API at `http://127.0.0.1:5080/api/health/ready`, stop, start again
  without changing tracked files.
- **Done when:** every README step worked as written, or each deviation is fixed in the README and the walkthrough is
  repeated.
- **Traces:** AT-001, FR-001, FR-002, NFR-005, US-001 scenarios 1 and 2 · plan §7

### T-602 — `verification.md`

- **Slice / issue:** Acceptance / #16
- **Depends on:** T-601, T-503
- **Files:** `docs/specs/001-project-foundation/verification.md` (new)
- **Do:** one row per AT-001 … AT-011 with the evidence (test name and CI run, manual review notes, links) and the
  result; list any gap or approved exception.
- **Done when:** all eleven rows have evidence and a result.
- **Traces:** AT-001 … AT-011 · spec §9, §12

### T-603 — Definition of Done and register

- **Slice / issue:** Acceptance / #16
- **Depends on:** T-602
- **Files:** `docs/specs/001-project-foundation/spec.md` (§12 checkboxes only), `docs/SDD-DOCUMENT-REGISTER.md`
- **Do:** tick each SPEC-001 Definition of Done item that has evidence; update the register (SDD-005, Gate D, GAP-11,
  counts, history).
- **Done when:** every Definition of Done item is ticked with evidence or carries an approved exception, and the
  register shows Gate D complete.
- **Traces:** spec §12 · register Gate D

## 9. Traceability

| Requirement | Tasks |
|---|---|
| AT-001 | T-107, T-308, T-601 |
| AT-002 | T-202, T-301, T-304 |
| AT-003 | T-202, T-302, T-304 |
| AT-004 | T-303, T-304, T-305, T-306, T-307 |
| AT-005 | T-202, T-205, T-206 |
| AT-006 | T-102, T-501 |
| AT-007 | T-403, T-404, T-407 |
| AT-008 | T-403, T-405, T-407 |
| AT-009 | T-403, T-406, T-408 |
| AT-010 | T-501, T-502, T-503 |
| AT-011 | T-504 |
| FR-001 | T-107, T-207, T-308, T-504, T-601 |
| FR-002 | T-104, T-201, T-308, T-601 |
| FR-003 | T-301, T-302, T-304 |
| FR-004 | T-301, T-302, T-304 |
| FR-005 | T-303, T-304, T-305, T-306 |
| FR-006 | T-102, T-201, T-204 |
| FR-007 | T-205, T-206, T-207 |
| FR-008 | T-201, T-205, T-207 |
| FR-009 | T-106, T-401, T-402, T-404, T-407 |
| FR-010 | T-405, T-407 |
| FR-011 | T-203, T-204, T-303, T-305, T-306, T-307, T-406, T-408 |
| FR-012 | T-105, T-106, T-501 |
| FR-013 | T-502, T-503, T-505 |
| FR-014 | T-504 |
| NFR-001 | T-102, T-405, T-407, T-501 |
| NFR-002 | T-201, T-308, T-504 |
| NFR-003 | T-404, T-407 |
| NFR-004 | T-203, T-204, T-207, T-303, T-307, T-501 |
| NFR-005 | T-101, T-103, T-107, T-601 |
| NFR-006 | T-302, T-304 |

## 10. Change history

| Date | Version | Change |
|---|---|---|
| 2026-11-29 | 0.1 | First draft from plan v1.0.0 (issue #10): 38 tasks in five slices and the acceptance issue. Maintainer decisions in session: one issue and one pull request per slice (split above about 600 lines), the task template and size rule, test first for behavior, change rules, status tracked only in the slice issues. |
| 2026-11-29 | 1.0.0 | Approved by the maintainer in session ("duyệt") after review of draft v0.1, which the checks had corrected (AT-004 trace of T-304, full paths in T-106). Gate C complete. |
| 2026-12-10 | 1.0.1 | Environment wording follows ADR-002 (native Windows 11 instead of WSL2): §1, T-107, T-502, T-504, T-601. No task, Done when or Traces change. |
