# Family Memories — Spec-Driven Development

This repository uses SDD. Review the **[SDD Document Register](docs/SDD-DOCUMENT-REGISTER.md)** before generating or editing project documentation. The register tracks real files, draft/approved status, missing design sources and next actions.

## Current documents

```text
docs/
├── README.md                       # navigation page for docs/
├── SDD-DOCUMENT-REGISTER.md        # living documentation inventory (status source of truth)
├── specs/
│   ├── 001-project-foundation/
│   │   ├── spec.md                 # SPEC-001 v1.2.0, approved (health routes, PR #35)
│   │   ├── plan.md                 # v1.1.0, approved (Gate B, issue #9; ADR-002)
│   │   ├── tasks.md                # v1.0.1, approved (Gate C, issue #10)
│   │   ├── verification.md         # v1.0.0, AT-001 … AT-011 passed (Gate D, issue #16)
│   │   └── checklists/
│   │       └── requirements.md     # review checklist; audit complete (issue #7)
│   ├── 003-home-server-deployment/
│   │   ├── spec.md                 # SPEC-003 v1.0.0, approved
│   │   ├── plan.md                 # v1.0.0, approved (issue #60)
│   │   └── tasks.md                # v1.0.0, approved (issue #61)
│   ├── 005-photo-upload/
│   │   ├── spec.md                 # SPEC-005 v1.1.0, approved (issue #94)
│   │   ├── plan.md                 # v1.5.2, approved (issue #95)
│   │   ├── tasks.md                # v1.5.0, approved (issues #99 … #103, #116, #138)
│   │   └── verification.md         # v1.0.3, AT-501 … AT-516 passed, AT-517 open (issues #103, #138)
│   ├── 006-google-drive-backup/
│   │   ├── spec.md                 # SPEC-006 v1.0.0, approved
│   │   ├── plan.md                 # v1.0.2, approved
│   │   └── tasks.md                # v1.0.1, approved (issues #121 … #124)
│   ├── 007-photo-posts/
│   │   ├── spec.md                 # SPEC-007 v1.0.0, approved
│   │   ├── plan.md                 # v1.4.4, approved
│   │   ├── tasks.md                # v1.1.1, approved (issues #148 … #152)
│   │   └── verification.md         # v1.0.0, 23 of 26 passed; AT-720, AT-724, AT-726 open (#152, #180)
│   ├── 004-family-access/
│   │   ├── spec.md                 # SPEC-004 v1.0.0, approved
│   │   ├── plan.md                 # v1.0.0, approved
│   │   ├── tasks.md                # v1.0.0, approved
│   │   └── verification.md         # v1.0.0, AT-401 … AT-414 passed (Gate D, issue #78)
│   └── 002-azure-deployment/       # deferred (ADR-003)
│       ├── spec.md                 # SPEC-002 v1.0.1, deferred (ADR-003)
│       ├── plan.md                 # v1.0.0, approved (issue #25)
│       ├── tasks.md                # v1.0.0, approved (Gate C, issue #27)
│       └── checklists/
│           └── requirements.md     # review checklist; complete (issue #24)
├── operations/
│   ├── home-server-runbook.md      # v1.10.1, approved on merge (issue #124)
│   ├── azure-portal-runbook.md     # Azure runbook, deferred (ADR-003)
│   └── release-guide.md            # Azure release guide, deferred (ADR-003)
├── architecture/
│   ├── backend-design.md           # backend design v1.0.0, approved
│   ├── frontend-design.md          # frontend design v1.0.0, approved
│   └── technical-design.md         # technical design v1.0.0, approved
├── design/
│   ├── ui-ux-reference.md          # approved mockup reference and provenance
│   └── mockups/                    # approved mockup images (web, mobile browser)
├── product/
│   ├── requirements.md             # product baseline v1.0.0, approved
│   └── sources/
│       └── family-memories-product-evidence.md  # ChatGPT evidence export (source record)
└── adr/
    ├── README.md                   # ADR policy and index
    ├── ADR-001-azure-deployment-target.md  # superseded by ADR-003
    ├── ADR-002-windows-native-development.md  # accepted 2026-12-10
    └── ADR-003-home-server-deployment.md  # accepted 2026-12-10
```

See the register for the authoritative status of each file.

## SDD workflow

1. **Specify** — Write observable requirements in `spec.md`.
2. **Approve** — Maintainer reviews scope and records approval.
3. **Plan** — Generate and approve `plan.md`, reconciling actual backend/frontend/TDD design documents.
4. **Tasks** — Generate `tasks.md` from an approved plan with FR/AT traceability.
5. **Implement / verify** — Build, test, document acceptance evidence and update the register.

Whenever a document is generated, renamed, approved, or superseded, **update `docs/SDD-DOCUMENT-REGISTER.md` in the same change**. This does not happen automatically without a tool/agent following the policy.

## Deployment target

Production runs on **the maintainer's home server**, a Windows computer published through Cloudflare Tunnel
([ADR-003](docs/adr/ADR-003-home-server-deployment.md)). It is specified in
[SPEC-003](docs/specs/003-home-server-deployment/spec.md) (approved) and is **not** part of the local foundation. Azure
([SPEC-002](docs/specs/002-azure-deployment/spec.md)) is deferred; no Azure resource exists. Local development needs
neither, and no public exposure.

## Local development

The supported and verified development environment is **native Windows 11**
([ADR-002](docs/adr/ADR-002-windows-native-development.md); plan §2, §7). Every command below runs in **PowerShell 7**,
from the repository root unless stated otherwise.

### Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Windows 11 | 64-bit | With PowerShell 7 (`winget install Microsoft.PowerShell`). |
| .NET SDK | **10.0.115** (`global.json`; later 10.0.1xx patches are accepted) | `winget install Microsoft.DotNet.SDK.10 --version 10.0.115`; add `--force` if a newer SDK is already installed. SDKs install side by side, and `global.json` selects the right one. |
| Node.js | **24** (`.nvmrc`) with npm | Install with [nvm-windows](https://github.com/coreybutler/nvm-windows), then `nvm install 24` and `nvm use 24`. `nvm use` changes Node for the **whole machine**, so switch back for other projects. |
| Docker | Docker Desktop | `docker info` must work, and `docker compose version` must print Compose v2 or later. |
| Git | Git for Windows | Configure `user.name` and `user.email`. Its Git Bash also runs `scripts/verify.sh`. |

### Setup

```powershell
dotnet tool restore        # local tools from .config/dotnet-tools.json (dotnet-ef)
dotnet restore FamilyMemories.slnx

# 1. Local database settings. infra/.env is ignored by Git; choose your own local password in it.
Copy-Item infra/.env.example infra/.env

# 2. Start the database and wait until it is healthy
docker compose -f infra/compose.dev.yml up -d --wait

# 3. Give the API its connection string through .NET user secrets (stored in your Windows profile, outside the
#    repository), built from the values in infra/.env
$db = @{}
Get-Content infra/.env | Where-Object { $_ -match '^(\w+)=(.*)$' } | ForEach-Object { $db[$Matches[1]] = $Matches[2] }
$connection = "Host=127.0.0.1;Port=$($db.POSTGRES_PORT);Database=$($db.POSTGRES_DB);" +
    "Username=$($db.POSTGRES_USER);Password=$($db.POSTGRES_PASSWORD)"
dotnet user-secrets set "ConnectionStrings:Database" $connection --project src/backend/FamilyMemories.Api

# 4. Choose a folder for the photos, outside the repository and OneDrive. The API does not start without it.
$photos = Join-Path $env:LOCALAPPDATA "family-memories\photos"
New-Item -ItemType Directory -Force $photos | Out-Null
dotnet user-secrets set "Photos:Folder" $photos --project src/backend/FamilyMemories.Api

# 5. Apply the database migrations. Never automatic at API startup; running it again is a safe no-op.
dotnet ef database update --project src/backend/FamilyMemories.Infrastructure --startup-project src/backend/FamilyMemories.Api
```

Instead of user secrets, the API also reads the environment variables `ConnectionStrings__Database` and
`Photos__Folder`.

### Start

```powershell
docker compose -f infra/compose.dev.yml up -d --wait     # database on 127.0.0.1 only
dotnet run --project src/backend/FamilyMemories.Api      # API on http://127.0.0.1:5080 (Ctrl+C stops it)
```

The API listens on loopback over HTTP only; HTTPS is provided by Cloudflare in production (SPEC-003). It never applies
migrations at startup: run Setup step 5 after pulling a change that adds one.

In a second terminal, start the frontend and open <http://localhost:5173>:

```powershell
npm --prefix src/frontend ci           # first time, and after package-lock.json changes
npm --prefix src/frontend run dev      # UI on http://localhost:5173 (Ctrl+C stops it)
```

The UI sends `/api` requests to the local API. It also works without the API and then shows that the server is
unreachable.

### Stop

```powershell
docker compose -f infra/compose.dev.yml down             # stops the database and KEEPS its data
```

The data lives in the named Docker volume `family-memories_db-data`, so the next start finds the same database
and migration history.

**Reset the local database (destructive).** ⚠️ The command below **permanently deletes all local database data**.
Use it only when you want an empty database; afterwards run Setup steps 2 and 4 again.

```powershell
docker compose -f infra/compose.dev.yml down -v           # DELETES the data volume
```

### Test

**One command runs every check** before you open a pull request. Docker Desktop must be running, Node 24 must be active
(`nvm use 24`), and `npm run dev` must be stopped:

```powershell
& "C:\Program Files\Git\bin\bash.exe" scripts/verify.sh
```

It stops at the first failing stage and prints its name after `FAILED:`. Add group names to run only a part, for example
`scripts/verify.sh frontend browser`. Every pull request runs the same groups in GitHub Actions
([`ci.yml`](.github/workflows/ci.yml)):

| Group | What it checks | CI job |
|---|---|---|
| `repository` | Same PostgreSQL image tag in Compose and the tests; no secrets in the tracked files (gitleaks) | Repository checks |
| `backend` | Build, format, tests | Backend |
| `frontend` | Lint, format, types, component tests, build | Frontend |
| `browser` | Browser tests at 360, 768 and 1280 px | Browser tests |

To build and check the production image, which CI also does, run `scripts/verify-image.sh` the same way.

After a change in `infra/home-server/` or the runbook, also test the scripts of the home server in **Windows PowerShell
5.1**. The tests work on copies in a temporary folder, with their own Docker Compose project and invented photos. A local
folder takes the place of Google Drive; the first run downloads rclone and compares its checksum. CI runs them in the job
**Home server scripts**, with a PostgreSQL in place of Docker:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tests\home-server\run-tests.ps1
```

Add `-Only 'B5*'` to run only the cases whose names match.

The `http proxy error` lines of the browser tests are expected: they run without a backend on purpose.

The checks one by one. Backend tests (Docker must be running: each test run starts its own disposable PostgreSQL
containers and never touches the Compose database):

```powershell
dotnet test
```

Frontend tests. The browser tests start their own dev server without a backend, so **stop `npm run dev` first**:

```powershell
cd src/frontend
npm test                               # component tests
npx playwright install chromium        # first time, and after a Playwright update
npm run e2e                            # browser tests at 360, 768 and 1280 px
```

Check a running API by hand:

```powershell
curl.exe -i http://127.0.0.1:5080/api/health/live     # 200 {"status":"healthy"} while the API process serves HTTP
curl.exe -i http://127.0.0.1:5080/api/health/ready    # 200 {"status":"healthy"} if the database is reachable,
                                                      # 503 {"status":"unhealthy"} if it is not
```

### Troubleshooting

- **`node --version` is not 24:** run `nvm use 24` (see Prerequisites).
- **`dotnet`, `node` or `docker` is not recognized:** install it (see Prerequisites) and open a new terminal.
- **`dotnet --version` is not 10.0.1xx:** another SDK is installed or selected; `global.json` requires the
  10.0.1xx band.
- **`docker` cannot connect to the Docker daemon:** start Docker Desktop and wait until it reports that it is running.
- **`required variable POSTGRES_... is missing a value`:** `infra/.env` does not exist; run Setup step 1.
- **The API stops with `The configuration value 'ConnectionStrings:Database' is missing` (or `is not a valid
  PostgreSQL connection string`):** run Setup step 3. The message never shows the value, because it contains the
  password.
- **The first migration prints `fail: ... Failed executing DbCommand` for `__EFMigrationsHistory`:** expected on an
  empty database, because EF Core looks for that table before it creates it. The command succeeded if it ends with
  `Done.`
- **The database does not become healthy:** check `docker compose -f infra/compose.dev.yml ps` and
  `docker compose -f infra/compose.dev.yml logs db`. If you changed `POSTGRES_PASSWORD` after the first start, the
  old password is still stored in the volume: set the old value back, or reset the database (see Stop).
- **Port 5432 is already taken:** set another `POSTGRES_PORT` in `infra/.env`, start the database again, and repeat
  Setup step 3 so the connection string uses the new port.
- **`/api/health/ready` returns 503:** the API runs but cannot reach the database. The API console shows a warning
  `Database readiness check failed` with the exception type, the PostgreSQL `SqlState` and the request's `TraceId`.
  `NpgsqlException` with no `SqlState`: the database is not running, so start it (see Start). `28P01`: wrong
  password, and `3D000`: wrong database name, so fix the connection string (Setup step 3). Readiness recovers on its
  own, without restarting the API.
- **The frontend or the browser tests fail because port 5173 is in use:** the port is fixed, so Vite stops instead of
  moving to another one. Stop the other process, usually a running `npm run dev`
  (`Get-NetTCPConnection -LocalPort 5173 -State Listen` shows its process ID).
- **`bash scripts/verify.sh` cannot find `dotnet`, `node` or `docker`:** plain `bash` in PowerShell can start WSL. Use the
  Git Bash path shown in Test.
- **`dotnet run` fails with `address already in use` for port 5080:** another process holds the port; stop it
  (`Get-NetTCPConnection -LocalPort 5080 -State Listen` shows its process ID). The same applies to port 5432: a database
  left running in WSL2 also holds it.

## Development and production

Everything above is for **local development only**. The database, the API and the frontend listen on this machine's
loopback address, so no public exposure, inbound port or router port forwarding is needed, and none should be set up.

**Production** will run on the maintainer's home server, as specified in
[SPEC-003](docs/specs/003-home-server-deployment/spec.md) (approved). CI only checks the code and deploys nothing. The local database and its
password are never used in production, and no real family data may be stored until sign-in exists.

## Implementing a slice with Claude Code

The project skill [`implement-slice`](.claude/skills/implement-slice/SKILL.md) runs one Gate D issue task by task
from [`tasks.md`](docs/specs/001-project-foundation/tasks.md): it checks the environment, writes tests first, proves
each **Done when**, and stops for the maintainer's review before it commits. Start Claude Code in the repository root
and run, for example:

```text
/implement-slice 12
```

## Current Milestone 1 state (2026-12-10)

- **Gate D complete** (issue #16): SPEC-001 is implemented, and all eleven acceptance scenarios pass
  ([`verification.md`](docs/specs/001-project-foundation/verification.md)).
- SPEC-001: v1.2.0 **Approved** by maintainer (2026-11-27, health routes under `/api`, PR #35); v1.1.0 approved
  2026-11-27 (PR #19); v1.0.0 approved 2026-11-11.
- SPEC-003 Home Server Deployment: **Approved v1.0.0** (ADR-003, 2026-12-10); SPEC-002 Azure Deployment is **deferred**.
- `plan.md`: **Approved v1.0.0** by maintainer (2026-11-29, issue #9), v1.1.0 after ADR-002; Gate B complete. Every
  technology choice is ratified and recorded in its owning design: native Windows 11 (ADR-002), PostgreSQL 18 in Docker
  Compose with native toolchains, GitHub Actions, xUnit v3 with Testcontainers, pinned toolchains and fixed ports.
- Product Requirements: **Approved v1.0.0** by maintainer (2026-11-27, issue #2, PR #34).
- Backend Design: **Approved v1.0.0** by maintainer (2026-11-27, issue #3, PR #35); v1.1.0 confirms the plan
  decisions (issue #9).
- Frontend Design: **Approved v1.0.0** by maintainer (2026-11-29, issue #4); the technology stack, project
  structure, design tokens and the approved mockup images (`docs/design/`) are recorded in it; v1.1.0 confirms the
  plan decisions (issue #9).
- Technical Design Document: **Approved v1.0.0** by maintainer (2026-11-29, issue #5), written from scratch because
  the original was not recovered; records the Milestone 1 boundary agreement (SPEC-001 OQ-001, GAP-05 closed);
  v1.2.0 confirms the plan decisions (issue #9).
- `tasks.md`: **Approved v1.0.0** by maintainer (2026-11-29, issue #10); Gate C complete. 38 tasks in five slices,
  all done (#11 … #16).
- Work is tracked in the GitHub milestone *Milestone 1 - Project Foundation (SPEC-001)*; see tracking issue
  [#17](https://github.com/developzoneio/family-memories/issues/17).
