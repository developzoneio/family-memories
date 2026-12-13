# SPEC-003 — Implementation Tasks

> **Milestone:** 2 — Home Server Deployment  
> **Source:** [plan.md](plan.md) v1.0.0, [spec.md](spec.md) v1.0.0 and the
> [home server runbook](../../operations/home-server-runbook.md) v1.0.0  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-10 (stated in session, tracking issue #61); Gate C exit; v1.1.0 follows plan v1.1.0 (issue #66); v1.2.0 follows SPEC-003 v1.1.0 and plan v1.2.0 (issue #66)  
> **Version:** 1.2.0  
> **Last updated:** 2026-12-13

## 1. How to use this document

This file defines the tasks; their status is the checklist of each slice issue. The
rules of [SPEC-001 tasks](../001-project-foundation/tasks.md) §1 apply (size, test first, one pull request per slice,
change control), with these differences:

1. **IDs** are `T3-<slice><nn>`.
2. **Who** is **M** (the maintainer, on the server or in an online account) or **A** (the assistant, in this
   repository). The assistant never receives a password, token, ping address or the real domain name.
3. A server task is done when the named **runbook checklist items (C-nn)** hold. A step that differs from the runbook is
   fixed in the runbook, in the pull request of that slice.
4. **Evidence** goes in the issue as a short result, never with secrets, real addresses or unredacted screenshots.
5. **Scope:** nothing that SPEC-003 §6 excludes, and no real family data (NFR-301).

## 2. Slice overview

| Slice | Tasks | Who | Depends on |
|---|---|---|---|
| 1 — Application image (#64) | T3-101 … T3-105 | A; M for T3-105 | — |
| 2 — Server files (#65) | T3-201 … T3-205 | A | Slice 1 |
| 3 — Set up the server (#66) | T3-301 … T3-304 | M | Slice 2 |
| 4 — Operate (#67) | T3-401 … T3-405 | M | Slice 3 |
| Acceptance (#68) | T3-501 … T3-503 | M and A | Slices 1 … 4 |

## 3. Slice 1 — Application image

### T3-101 — The API serves the frontend

- **Who:** A · **Depends on:** — · **Files:** `Program.cs`, one new class in `FamilyMemories.Api`, one new test file
- **Do:** tests first. A page address returns `index.html`; a file returns itself; an unknown address under `/api`
  returns 404; both health routes are unchanged. `index.html` and `/version.json` are never cached by the browser;
  files under `/assets` are cached for a long time. Without built frontend files, as in development, the API still starts.
- **Done when:** `scripts/verify.sh backend` passes, including the new tests.
- **Traces:** FR-307, FR-308, NFR-306 · plan DEP-01

### T3-102 — Read secrets from files

- **Who:** A · **Depends on:** — · **Files:** `Program.cs`, `Configuration/StartupValidationTests.cs`
- **Do:** tests first. The connection string can come from a file in a folder of secret files; a missing folder is not
  an error; a malformed value stops startup and is never printed.
- **Done when:** `scripts/verify.sh backend` passes, including the new tests.
- **Traces:** FR-311, NFR-302 · plan §4

### T3-103 — Build the image

- **Who:** A · **Depends on:** T3-101, T3-102 · **Files:** `Dockerfile`, `.dockerignore` (new)
- **Do:** one image with the API, the built frontend, `/version.json` and the migration program. The commit is a build
  argument. Base images are pinned; the image runs as a user other than root.
- **Done when:** a locally built image, with a disposable PostgreSQL: the migration program runs twice and the second
  run changes nothing; a page, `/version.json` and both health routes answer correctly; `id` does not show `uid=0`.
- **Traces:** FR-303, FR-304, NFR-303 · plan §6

### T3-104 — Publish the image from CI, and remove the Azure files

- **Who:** A · **Depends on:** T3-103 · **Files:** `ci.yml`; delete `deploy.yml` and `staticwebapp.config.json`
- **Do:**
  1. On pull requests, build the image without publishing it.
  2. On pushes to `main`, after every other job passes, publish it as `ghcr.io/…:<commit SHA>`. Only this job gets
     `packages: write`. Pin every action to a commit SHA.
  3. Delete the two Azure files, and correct every mention of them in the code and the README.
- **Done when:** `actionlint` reports no error; the pull request shows the build and publishes nothing; after merge, the
  image of the merge commit exists.
- **Traces:** FR-303, NFR-302 · plan OQ-305, DEP-02

### T3-105 — Make the image public

- **Who:** M · **Depends on:** T3-104 merged
- **Do:** in GitHub, open the package settings and set its visibility to **Public**. The image holds only what this
  public repository already shows.
- **Done when:** `docker logout ghcr.io`, then `docker pull` of the image, succeeds.
- **Traces:** FR-303 · plan OQ-305

## 4. Slice 2 — Server files

All in `infra/home-server/`. Scripts run in the Windows PowerShell included in Windows, so nothing more is installed.

### T3-201 — Production Compose file and database role

- **Who:** A · **Depends on:** T3-103 · **Files:** `compose.yml`, the database start script, `scripts/verify.sh`
- **Do:** `app`, `db`, `cloudflared` and a one-time `migrate` service. No published port, restart policy `always`,
  pinned versions, each secret mounted only where it is needed. On first start, the database creates the role
  `family_memories_app`, which cannot change the schema. The repository check also covers this PostgreSQL tag.
- **Done when:** run locally with test secrets and without `cloudflared`: both health routes return 200 inside Docker;
  stopping `db` turns `ready` to 503; the application role cannot create a table; after Docker restarts, everything
  comes back by itself.
- **Traces:** FR-304, FR-307, FR-310, FR-312, NFR-303, NFR-304 · plan §3, §4

### T3-202 — `init-secrets.ps1`

- **Who:** A · **Depends on:** T3-201
- **Do:** create the secrets folder of plan §4 with restricted permissions; generate the database passwords; ask for the
  other values at masked prompts. Refuse to overwrite.
- **Done when:** run locally with invented values: the folder permissions are exactly those of C-05, nothing secret is
  printed, and a second run changes nothing.
- **Traces:** FR-311, NFR-302

### T3-203 — `release.ps1`

- **Who:** A · **Depends on:** T3-201, T3-202, T3-204
- **Do:** the five steps of plan §5, stopping at the first failure and naming it. A switch skips the public check, for
  the very first release and for local tests.
- **Done when:** locally: a release, a second release and a rollback succeed; a wrong SHA stops before anything changes;
  a failed migration leaves the old version running.
- **Traces:** FR-303, FR-304, FR-305

### T3-204 — `backup.ps1`

- **Who:** A · **Depends on:** T3-201
- **Do:** find the drive by the label `FM-BACKUP`, dump the database, check that the dump is readable, copy it, keep the
  newest 30 **backup files** and touch nothing else on the drive, then ping. Any failure sends a failure ping.
- **Done when:** locally, with a folder in place of the drive: a backup is restored by runbook Section 5; the 31st
  backup removes only the oldest; a missing drive and a stopped database each send a failure ping.
- **Traces:** FR-314, FR-315

### T3-205 — `ping.ps1`, `install-tasks.ps1` and the runbook

- **Who:** A · **Depends on:** T3-202, T3-203, T3-204
- **Do:** ping only when the public readiness address returns 200. Create both scheduled tasks for the signed-in user;
  running it again updates them. Correct the runbook where the files differ from it.
- **Done when:** locally, against a test address: 200 sends a ping, while 503 and no answer send none; both tasks appear
  in Task Scheduler and are removed after the test.
- **Traces:** FR-301, FR-313, FR-314

## 5. Slice 3 — Set up the server

### T3-301 — Windows, Docker, files and backup drive

- **Who:** M · **Depends on:** Slice 2 merged, T3-105 · **Runbook:** Steps 1 to 4
- **Done when:** C-07 and C-08 hold, `docker version` works, and the backup folder exists on the external drive. The
  drive is not renamed, reformatted or encrypted (plan v1.2.0 OQ-307).
- **Traces:** FR-301, FR-314

### T3-302 — Alerts, tunnel and secrets

- **Who:** M · **Depends on:** T3-301 · **Runbook:** Steps 5 to 7
- **Done when:** C-05 holds.
- **Traces:** FR-301, FR-311, FR-313

### T3-303 — First release and public address

- **Who:** M, A diagnoses · **Depends on:** T3-302 · **Runbook:** Steps 8 and 9
- **Done when:** C-01 to C-04, C-09, C-10 and C-14 hold. On mobile data, HTTPS has a valid certificate, HTTP is
  redirected, a page inside the app opens directly, and the status shows connected.
- **Traces:** FR-303, FR-306, FR-307, FR-308 · AT-303, AT-306, AT-307, AT-308

### T3-304 — Close the runbook

- **Who:** M reports, A edits · **Depends on:** T3-303 · **Files:** the runbook
- **Done when:** every deviation is corrected, and Steps 1 to 9 have no **[verify]** mark.
- **Traces:** FR-301, NFR-305 · AT-301

## 6. Slice 4 — Operate

### T3-401 — Tasks and alerts

- **Who:** M · **Depends on:** T3-304 · **Runbook:** Step 10
- **Done when:** after one night, C-11, C-12 and C-13 hold, with the backup run by hand in Step 10 and no scheduled
  backup task.
- **Traces:** FR-313, FR-314 · AT-313

### T3-402 — Failure drills

- **Who:** M · **Depends on:** T3-401
- **Do:** one at a time, undoing each before the next: stop `db`; disconnect the server from the internet for 20
  minutes; unplug the backup drive and run `backup.ps1 -Destination <backup-folder>`.
- **Done when:** with `db` stopped, the public `ready` returns 503 and `live` returns 200; each drill sends an email;
  everything is green again afterwards.
- **Traces:** FR-307, FR-313, FR-314 · AT-307, AT-312, AT-313

### T3-403 — Restart drill

- **Who:** M · **Depends on:** T3-401
- **Do:** restart the server, sign in, start Docker Desktop, and do nothing else.
- **Done when:** the site works at `<custom-domain>`.
- **Traces:** FR-312 · AT-311

### T3-404 — Release, rollback and restore drills

- **Who:** M · **Depends on:** T3-401 · **Runbook:** Sections 4 and 5
- **Do:** release a second commit, return to the first, then restore a backup as a drill.
- **Done when:** `/version.json` shows the first SHA again; the migration step reported nothing to do; the restored copy
  lists the same migrations, and is deleted.
- **Traces:** FR-304, FR-305, FR-315 · AT-304, AT-305, AT-314

### T3-405 — Isolation check

- **Who:** M · **Depends on:** T3-303
- **Do:** review the router. From another computer at home, try to connect to the server's ports 8080 and 5432.
- **Done when:** C-06 holds and both connections fail.
- **Traces:** FR-309, FR-310 · AT-309

## 7. Acceptance

### T3-501 — Audit the server

- **Who:** M · **Depends on:** Slices 1 … 4 · **Runbook:** Section 6
- **Do:** run the checklist. Also create a temporary ordinary Windows account, confirm that it cannot open the secrets
  folder, and delete it.
- **Done when:** C-01 … C-16 all hold, and the ordinary account is refused.
- **Traces:** FR-302, FR-311, NFR-301, NFR-303, NFR-304 · AT-302, AT-310

### T3-502 — Audit the repository

- **Who:** A, and M for the domain name · **Depends on:** T3-501
- **Do:** on the released commit, run `scripts/verify.sh`; search the repository and CI logs for secrets. The maintainer
  searches them for the real domain name.
- **Done when:** `scripts/verify.sh` exits 0 and neither search finds anything.
- **Traces:** FR-311, NFR-302, NFR-306 · AT-303, AT-310

### T3-503 — Verification report

- **Who:** A · **Depends on:** T3-502 · **Files:** `verification.md` (new), register, indexes
- **Done when:** AT-301 … AT-314 each have a result with evidence, and the register shows Milestone 2 complete.
- **Traces:** AT-301 … AT-314

## 8. Traceability

| Requirement | Tasks | Acceptance test: tasks |
|---|---|---|
| FR-301 | T3-205, T3-301, T3-302, T3-304 | AT-301: T3-304 |
| FR-302 | T3-501 | AT-302: T3-501 |
| FR-303 | T3-103, T3-104, T3-105, T3-203, T3-303 | AT-303: T3-303, T3-502 |
| FR-304 | T3-103, T3-201, T3-203, T3-404 | AT-304: T3-404 |
| FR-305 | T3-203, T3-404 | AT-305: T3-404 |
| FR-306 | T3-303 | AT-306: T3-303 |
| FR-307 | T3-101, T3-201, T3-303, T3-402 | AT-307: T3-303, T3-402 |
| FR-308 | T3-101, T3-303 | AT-308: T3-303 |
| FR-309 | T3-405 | AT-309: T3-405 |
| FR-310 | T3-201, T3-405 | AT-309: T3-405 |
| FR-311 | T3-102, T3-202, T3-302, T3-501, T3-502 | AT-310: T3-501, T3-502 |
| FR-312 | T3-201, T3-403 | AT-311: T3-403 |
| FR-313 | T3-205, T3-302, T3-401, T3-402 | AT-312: T3-402 |
| FR-314 | T3-204, T3-205, T3-301, T3-401, T3-402 | AT-313: T3-401, T3-402 |
| FR-315 | T3-204, T3-404 | AT-314: T3-404 |
| NFR-301 | T3-501 | AT-302: T3-501 |
| NFR-302 | T3-102, T3-104, T3-202, T3-502 | AT-310: T3-502 |
| NFR-303 | T3-103, T3-201, T3-501 | AT-310: T3-501 |
| NFR-304 | T3-201, T3-501 | AT-302: T3-501 |
| NFR-305 | T3-304 | AT-301: T3-304 |
| NFR-306 | T3-101, T3-502 | AT-303: T3-502 |
| NFR-307 | Milestone 4 | — |

## 9. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-10 | 0.1.0 | First draft from plan v1.0.0: 22 tasks in four slices and acceptance. |
| 2026-12-10 | 1.0.0 | **Approved** by the project maintainer. Issues created. |
| 2026-12-13 | 1.1.0 | T3-301: the drive is labelled `FM-BACKUP` and not encrypted, following plan v1.1.0 (issue #66). |
| 2026-12-13 | 1.2.0 | Manual backup, following SPEC-003 v1.1.0 and plan v1.2.0 (issue #66): T3-301 needs a backup folder instead of the `FM-BACKUP` label; T3-401 has no scheduled backup task; T3-402 passes the folder. |
