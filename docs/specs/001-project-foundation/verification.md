# SPEC-001 — Implementation Verification Report

> **Specification:** [`spec.md`](./spec.md) — SPEC-001 v1.2.0, approved  
> **Version:** 1.0.0  
> **Status:** Evidence complete; accepted when the maintainer merges the pull request of issue #16  
> **Verified:** 2026-12-10, commit [`3405067`](https://github.com/developzoneio/family-memories/commit/3405067055c79fa1ae7511ca9d79aa26fb5801e5)  
> **Tasks:** T-601, T-602 (issue [#16](https://github.com/developzoneio/family-memories/issues/16))

## 1. Result

**All eleven acceptance scenarios pass. No approved exception is needed.** Section 5 lists observations that do not
block acceptance.

| Check | Result |
|---|---|
| Clean-checkout walkthrough (Section 2) | Passed on native Windows 11 |
| `scripts/verify.sh` in the fresh clone | Exit code 0; `All checks passed: repository backend frontend browser` |
| Backend integration tests | 15 of 15 passed |
| Frontend component tests | 15 of 15 passed |
| Browser tests | 15 passed, 3 skipped by design (tests that apply to one size class only) |
| CI on the code under test | [Green run](https://github.com/developzoneio/family-memories/actions/runs/48507195478) (PR [#49](https://github.com/developzoneio/family-memories/pull/49)) |

## 2. Clean-checkout walkthrough (T-601)

A fresh clone of `feature/001-project-foundation`, following only the README. Tools: PowerShell 7.6.11, .NET SDK
10.0.115, Node 24.24.0, Docker Desktop 28.3.0, Docker Compose 2.38.1.

| README step | Result |
|---|---|
| Setup: restore tools and packages | Passed |
| Setup: `infra/.env` and start the database | Database healthy |
| Setup: user secrets | Saved |
| Setup: migration | `20261205143351_Baseline` applied; the second run reports "already up to date" |
| Start: API and frontend | API on `http://127.0.0.1:5080`, UI on `http://localhost:5173` |
| Stop, then start again | Works; the migration history is still there; `git status` is clean |
| Test: `scripts/verify.sh` | Exit code 0 |
| Reset (`down -v`), with another `POSTGRES_PORT` | Passed |

**How the run differed from the README**, so that it could not touch the maintainer's own data:

- A separate Compose project name and a separate `APPDATA` gave the clone its own database volume and user secrets.
- Node 24 was put first in `PATH` instead of running `nvm use`, which changes Node for the whole machine.
- The servers were stopped by ending their processes instead of pressing Ctrl+C.
- The machine already had the prerequisites, and its package and image caches were not cleared. Installing the
  prerequisites themselves was not tested.

## 3. Acceptance evidence

Backend tests are under `tests/backend/FamilyMemories.IntegrationTests/` and frontend paths under
`src/frontend/`. All of them run in CI.

| ID | Result | Automated evidence | Observed in the walkthrough |
|---|---|---|---|
| AT-001 | Pass | — | Section 2; API and frontend answer HTTP 200 at the documented addresses. |
| AT-002 | Pass | `Health/HealthyTests.cs` | `live` and `ready` return 200 `{"status":"healthy"}`. |
| AT-003 | Pass | `Health/DatabaseDownTests.cs` | Database stopped: `ready` 503 `{"status":"unhealthy"}`, `live` 200. Database started: `ready` 200 without restarting the API. |
| AT-004 | Pass | `Health/NoSensitiveOutputTests.cs`, `Errors/UnhandledExceptionTests.cs`, `Configuration/StartupValidationTests.cs`, `e2e/backend-down.spec.ts` | Health bodies hold only `status`. The API and dev-server logs contain neither the password nor a connection string. |
| AT-005 | Pass | `Database/MigrationTests.cs` | Migration run twice, both exit 0. After `down` and `up`, the history row is still there. |
| AT-006 | Pass | gitleaks in `scripts/verify.sh repository` (CI job *Repository checks*): no leaks found | Manual review of tracked files: only `infra/.env.example` (placeholders) and settings without secrets; `infra/.env` is ignored. The only images are the two mockups, whose publication the maintainer approved ([record](../../design/ui-ux-reference.md)). |
| AT-007 | Pass | `e2e/shell-layout.spec.ts` at 360, 768 and 1280 px | Chromium at 360 and 1280 px against the real API: overflow 0 px; screenshots reviewed. |
| AT-008 | Pass | `src/components/layout/AppShell.test.tsx` | Album, Dòng thời gian and Thành viên are disabled and labeled "Sắp ra mắt". The page sends only `GET /api/health/ready` and stores no cookie or browser data. |
| AT-009 | Pass | `e2e/backend-down.spec.ts`, `src/features/api-status/ApiStatus.test.tsx` | API stopped: the shell still renders at both widths and says "Chưa kết nối được máy chủ. Vui lòng thử lại sau." |
| AT-010 | Pass | [Failed run](https://github.com/developzoneio/family-memories/actions/runs/48506984851) with a test broken on purpose (job *Backend*), then the [green run](https://github.com/developzoneio/family-memories/actions/runs/48507195478) after the revert | `scripts/verify.sh` exit code 0. A failing check blocks merging ([#50](https://github.com/developzoneio/family-memories/pull/50), closed unmerged). |
| AT-011 | Pass | — | The database and API listen on `127.0.0.1` and the frontend on `::1` only. README "Development and production" explains the Azure boundary (SPEC-002). |

## 4. Requirement coverage

Every requirement in SPEC-001 §5 and §6 is a MUST for acceptance.

| Requirement | Evidence |
|---|---|
| FR-001, FR-002, NFR-005 | AT-001 |
| FR-003, FR-004 | AT-002, AT-003 |
| FR-005 | AT-004 |
| FR-006, NFR-001 | AT-006 |
| FR-007, FR-008 | AT-005 |
| FR-009, NFR-003 | AT-007 |
| FR-010 | AT-008 |
| FR-011 | AT-004, AT-009 |
| FR-012, FR-013 | AT-010 |
| FR-014, NFR-002 | AT-011 |
| NFR-004 | AT-004 (startup validation and readiness logs), AT-010 (the failing stage is named) |
| NFR-006 | AT-003 |

## 5. Observations

None of these blocks acceptance.

1. **First migration prints a `fail:` line.** On an empty database, EF Core logs a failed query for
   `__EFMigrationsHistory` before it creates that table. The command still succeeds. Explained in README
   Troubleshooting with this report.
2. **One low-severity npm advisory** (GHSA-3924-r96c-gp9w) in `minimatch`, a transitive dependency. Already reported
   in PR [#48](https://github.com/developzoneio/family-memories/pull/48); not changed here.
3. **The secret scan covers the tracked files, not the Git history**, as T-501 and AT-006 define it.

## 6. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-10 | 1.0.0 | First report: AT-001 … AT-011 all pass (issue #16). |
