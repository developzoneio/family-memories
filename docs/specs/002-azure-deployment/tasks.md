# SPEC-002 — Implementation Tasks

> **Milestone:** 2 — Azure Deployment  
> **Source:** [plan.md](plan.md) v1.0.0, [spec.md](spec.md) v1.0.1 and the
> [Azure Portal runbook](../../operations/azure-portal-runbook.md) v1.0.0  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-10 (stated in session, issue #27); Gate C exit  
> **Version:** 1.0.0  
> **Last updated:** 2026-12-10

> **Deferred, 2026-12-10:** production runs on the maintainer's home server instead
> ([ADR-003](../../adr/ADR-003-home-server-deployment.md)). This document is kept as the starting point if Azure returns. **Do not follow it now.**

## 1. How to use this document

This file defines the tasks; their status is the checklist of each slice issue. The rules of
[SPEC-001 tasks](../001-project-foundation/tasks.md) §1 apply (size, test first, one pull request per slice, change
control), with these differences:

1. **IDs** are `T2-<slice><nn>`, so they cannot be confused with SPEC-001 tasks.
2. **Who** is **M** (the maintainer, in the Azure Portal, at the DNS provider or with a production password) or **A**
   (the assistant, in this repository). The assistant never receives a password, token or real domain name.
3. A Portal task is done when the named **runbook checklist items (C-nn)** hold. A step that differs from the runbook is
   fixed in the runbook, in the pull request of that slice.
4. **Evidence** goes in the issue as a short result, never with real names, addresses, secrets or unredacted screenshots.
5. **Scope:** nothing that SPEC-002 §6 excludes, and no real family data (NFR-201).

**Cost gate:** nothing costs money before **T2-203**. The maintainer says explicitly to start it.

## 2. Slice overview

Code comes first, so that the paid environment does not sit idle while the pipeline is written.

| Slice | Issue | Tasks | Depends on | Costs money |
|---|---|---|---|---|
| 1 — Deployment pipeline | #56 | T2-101 … T2-106 | — | No |
| 2 — Provision Azure | #28 | T2-201 … T2-207 | Slice 1 | From T2-203 |
| 3 — Deploy and roll back | #29 | T2-301 … T2-304 | Slice 2 | Yes |
| 4 — Operate | #30 | T2-401 … T2-404 | Slice 3 | Yes |
| Acceptance | #31 | T2-501 … T2-503 | Slices 1 … 4 | Yes |

## 3. Slice 1 — Deployment pipeline (#56)

### T2-101 — Run CI on `main`

- **Who:** A · **Depends on:** — · **Files:** `.github/workflows/ci.yml`
- **Do:** add a `push` trigger for `main`. Give each pushed commit its own concurrency group: with the current group, a
  second merge would cancel the first run and leave that commit undeployable.
- **Done when:** after merge, `gh run list --workflow ci.yml --event push --branch main` shows a successful run for the
  merge commit.
- **Traces:** FR-203 · plan §5 item 1

### T2-102 — Route deep links to the app

- **Who:** A · **Depends on:** — · **Files:** `src/frontend/public/staticwebapp.config.json` (new)
- **Do:** add a navigation fallback to `/index.html` that excludes built assets and `/version.json`.
- **Done when:** after `npm run build` in `src/frontend`, `dist/staticwebapp.config.json` exists and is valid JSON.
  T2-303 proves the behavior in Azure.
- **Traces:** FR-203, FR-207 · plan §5 item 3 · Frontend Design OQ-F13

### T2-103 — Log the API version at startup

- **Who:** A · **Depends on:** — · **Files:** `Program.cs` and one new class in `FamilyMemories.Api`; one new test file
- **Do:** first write a test that expects one startup log entry with the commit SHA of the build, and see it fail; then
  implement it. Health responses do not change.
- **Done when:** `scripts/verify.sh backend` passes, including the new test.
- **Traces:** FR-203 · plan §5 item 4 · SPEC-001 FR-005

### T2-104 — Prove that an unresolved Key Vault reference fails safely

- **Who:** A · **Depends on:** — · **Files:** `Configuration/StartupValidationTests.cs`
- **Do:** test startup with the text `@Microsoft.KeyVault(...)` as the connection string. This protects existing
  behavior, so it may pass at once; change the validator only if it fails.
- **Done when:** `scripts/verify.sh backend` passes; the test proves that startup stops and the output does not contain
  the value.
- **Traces:** FR-208, NFR-202 · plan §3

### T2-105 — Deployment workflow

- **Who:** A · **Depends on:** T2-101, T2-102, T2-103 · **Files:** `.github/workflows/deploy.yml` (new)
- **Do:**
  1. Manual start with a full commit SHA, passed to scripts through an environment variable, never inserted into them.
     One deployment at a time; a running one is never cancelled.
  2. **Gate:** refuse a SHA that is not on `main` or has no successful CI run for a push.
  3. **Build** without any secret: publish the API, build the frontend, write `/version.json`.
  4. **Deploy** in the environment `production`: sign in with OpenID Connect, deploy the API, then the frontend.
  5. **Check** through the public address, without printing it: `/version.json` has the SHA, and both health routes
     return 200.
  6. Pin every action to a commit SHA, with least permissions per job, as in `ci.yml`.
- **Done when:** `actionlint` reports no error; after merge, a run with a SHA that is not on `main` fails at the gate
  with that reason.
- **Traces:** FR-203, FR-205, NFR-202, NFR-203 · plan §4, §5

### T2-106 — Release, rollback and restore guide

- **Who:** A · **Depends on:** T2-105 · **Files:** `docs/operations/release-guide.md` (new), indexes, register
- **Do:** write the release, migration, rollback and restore procedures of plan §5 and §6 as exact commands. The
  connection string is typed at a masked prompt and removed afterwards; the temporary firewall rule is deleted at the end
  of every procedure that opens one.
- **Done when:** the maintainer approves the guide, and its migration commands succeed twice against the local database.
- **Traces:** FR-203, FR-204, FR-205, FR-211 · plan §5, §6

## 4. Slice 2 — Provision Azure (#28)

### T2-201 — Prepare

- **Who:** M · **Depends on:** Slice 1 · **Runbook:** §1
- **Done when:** every §1.1 value is in the password manager, and the §1.4 availability check passes.
- **Traces:** FR-201, NFR-204 · plan R-204

### T2-202 — Resource group, budget, Key Vault, alert recipient

- **Who:** M · **Depends on:** T2-201 · **Runbook:** Steps 1 to 4
- **Done when:** C-03 and C-04 hold, and the test alert email arrives.
- **Traces:** FR-201, FR-208, FR-212 · AT-212

### T2-203 — Database and application role (**cost starts**)

- **Who:** M · **Depends on:** T2-202 and an explicit decision to start spending · **Runbook:** Steps 5 and 6
- **Done when:** C-06 and C-08 hold, and the Step 6 check shows that the application role cannot create a table.
- **Traces:** FR-201, FR-208, NFR-203

### T2-204 — API host and its database access

- **Who:** M · **Depends on:** T2-203 · **Runbook:** Steps 7 and 8
- **Done when:** C-05, C-07, C-09, C-10, C-11 and C-14 hold.
- **Traces:** FR-206, FR-208, FR-209, NFR-203

### T2-205 — Website and custom domain

- **Who:** M · **Depends on:** T2-204 · **Runbook:** Steps 9 and 10
- **Done when:** C-12 and C-16 hold.
- **Traces:** FR-206, FR-207

### T2-206 — GitHub deployment access

- **Who:** M · **Depends on:** T2-205 · **Runbook:** Step 11
- **Done when:** C-15 and C-17 hold.
- **Traces:** FR-203, NFR-202, NFR-203

### T2-207 — Check security and correct the runbook

- **Who:** M runs the checks, A edits · **Depends on:** T2-206 · **Files:** the runbook
- **Do:** open the site over HTTP and HTTPS; try to connect to the database from an address with no rule; resolve every
  **[verify]** mark and every deviation.
- **Done when:** HTTP is redirected or refused; HTTPS has a valid certificate; the connection fails; the runbook has no
  **[verify]** mark outside Step 12.
- **Traces:** FR-201, FR-206, FR-209, NFR-205 · AT-201, AT-206, AT-209

## 5. Slice 3 — Deploy and roll back (#29)

### T2-301 — Apply the baseline migration

- **Who:** M · **Depends on:** T2-207
- **Do:** follow the release guide, and run the migration twice.
- **Done when:** the second run reports that the database is already up to date, and C-07 shows no temporary rule.
- **Traces:** FR-204 · AT-204

### T2-302 — First deployment

- **Who:** M starts it, A diagnoses · **Depends on:** T2-301
- **Done when:** `deploy.yml` succeeds; `/version.json` and the API startup log both show the chosen SHA.
- **Traces:** FR-203 · AT-203

### T2-303 — Check the deployed application

- **Who:** M · **Depends on:** T2-302
- **Do:** on a computer and a phone, open the site and reload an address that is not the home page.
- **Done when:** both load the app; the status shows connected; both health routes return 200; the App Service address
  refuses direct requests.
- **Traces:** FR-207 · AT-207

### T2-304 — Roll back once

- **Who:** M · **Depends on:** T2-303
- **Do:** deploy a second commit, then deploy the first SHA again.
- **Done when:** `/version.json` shows the first SHA again and both health routes return 200.
- **Traces:** FR-205 · AT-205

## 6. Slice 4 — Operate (#30)

### T2-401 — Monitoring

- **Who:** M · **Depends on:** T2-304 · **Runbook:** Step 12
- **Done when:** C-13 and C-18 hold, and the runbook has no **[verify]** mark left.
- **Traces:** FR-210

### T2-402 — Outage drill

- **Who:** M · **Depends on:** T2-401
- **Do:** stop the PostgreSQL server, wait for the email, then start the server again.
- **Done when:** while stopped, `ready` returns 503 and `live` returns 200; the email arrives within 30 minutes; after
  the start, `ready` returns 200 without restarting the API.
- **Traces:** FR-207, FR-210 · AT-207, AT-210

### T2-403 — Restore drill

- **Who:** M · **Depends on:** T2-402 (a running server)
- **Do:** follow the release guide: restore to a separate server and read its migration history.
- **Done when:** the history matches the original, and the restored server is **deleted the same day**.
- **Traces:** FR-211 · AT-211

### T2-404 — Confirm the budget

- **Who:** M · **Depends on:** T2-202
- **Done when:** C-03 holds, and actual spending is visible in Cost Management and consistent with plan §6.
- **Traces:** FR-212 · AT-212

## 7. Acceptance (#31)

### T2-501 — Audit the environment

- **Who:** M · **Depends on:** Slices 1 … 4 · **Runbook:** §3
- **Done when:** C-01 … C-19 all hold.
- **Traces:** FR-202, NFR-201, NFR-204 · AT-202

### T2-502 — Audit the repository

- **Who:** A · **Depends on:** T2-501
- **Do:** on the deployed commit, run `scripts/verify.sh` with no Azure account; search the CI and deployment logs for
  secrets. The maintainer searches them for the real domain name.
- **Done when:** `scripts/verify.sh` exits 0 and neither search finds anything.
- **Traces:** FR-208, NFR-202, NFR-206 · AT-203, AT-208

### T2-503 — Verification report

- **Who:** A · **Depends on:** T2-502 · **Files:** `docs/specs/002-azure-deployment/verification.md` (new), register,
  indexes
- **Done when:** AT-201 … AT-212 each have a result with evidence, and the register shows Milestone 2 complete.
- **Traces:** AT-201 … AT-212

**AT-201:** T2-201 … T2-207 count as its evidence, because the maintainer then builds a fresh resource group from the
runbook. A second, parallel environment is not built: the custom domain can point to only one of them.

## 8. Traceability

| Requirement | Tasks |
|---|---|
| FR-201 | T2-201, T2-202, T2-203, T2-207 |
| FR-202 | T2-501 |
| FR-203 | T2-101, T2-102, T2-103, T2-105, T2-106, T2-206, T2-302 |
| FR-204 | T2-106, T2-301 |
| FR-205 | T2-105, T2-106, T2-304 |
| FR-206 | T2-204, T2-205, T2-207 |
| FR-207 | T2-102, T2-205, T2-303, T2-402 |
| FR-208 | T2-104, T2-202, T2-203, T2-204, T2-502 |
| FR-209 | T2-204, T2-207 |
| FR-210 | T2-401, T2-402 |
| FR-211 | T2-106, T2-403 |
| FR-212 | T2-202, T2-404 |
| NFR-201 | T2-501 |
| NFR-202 | T2-104, T2-105, T2-206, T2-502 |
| NFR-203 | T2-105, T2-203, T2-204, T2-206 |
| NFR-204 | T2-201, T2-501 |
| NFR-205 | T2-207 |
| NFR-206 | T2-502 |
| AT-201 | T2-207 |
| AT-202 | T2-501 |
| AT-203 | T2-302, T2-502 |
| AT-204 | T2-301 |
| AT-205 | T2-304 |
| AT-206 | T2-207 |
| AT-207 | T2-303, T2-402 |
| AT-208 | T2-502 |
| AT-209 | T2-207 |
| AT-210 | T2-402 |
| AT-211 | T2-403 |
| AT-212 | T2-202, T2-404 |

T2-503 covers every AT by writing the report.

## 9. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-10 | 0.1.0 | First draft from plan v1.0.0 (issue #27): 24 tasks in four slices and the acceptance issue. |
| 2026-12-10 | 1.0.0 | **Approved** by the project maintainer, including that the first build counts as AT-201 evidence (§7). Slice 1 is issue #56. |
