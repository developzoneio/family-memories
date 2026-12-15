---
name: implement-slice
description: Implement one SPEC-005 Gate D issue (#99, #100, #101, #102 or the acceptance issue #103) task by task from docs/specs/005-photo-upload/tasks.md — preconditions, live-server isolation, test first, Done-when verification, scope control, stop for maintainer review before committing, then the pull request into main. Use when asked to implement, continue or resume a SPEC-005 slice issue, for example "/implement-slice 99".
---

# Implement a SPEC-005 slice

You implement **one** slice issue of Milestone 4 (photo upload and renditions) by following its tasks in
`docs/specs/005-photo-upload/tasks.md`. The tasks, their order and their **Done when** checks are already approved by
the maintainer (Gate C). Your job is to execute them faithfully, prove each one, and stop for review.

Reply to the maintainer in the language they write in. Keep code, comments, commit messages and pull request text in
English.

## 0. Inputs

The argument is the issue number. If it is missing, ask for it.

| Issue | Slice | Tasks | `tasks.md` section | Must be merged first |
|---|---|---|---|---|
| #99 | 1 — Storing photos | T5-101 … T5-105 | §3 | #96, #97, #98 (the SPEC-005 documents) |
| #100 | 2 — Renditions | T5-201 … T5-203 | §4 | #99 |
| #101 | 3 — Pages | T5-301 … T5-305 | §5 | #100 |
| #102 | 4 — Server and backup | T5-401 … T5-403 | §6 | #101; T5-403 also needs the home server (#67, #68) |
| #103 | Acceptance | T5-501 … T5-502 | §7 | #99 … #102 |

If `tasks.md` §2 disagrees with this table, `tasks.md` wins.

## 1. This workstation is the live server

The development computer is also the production home server. Its Compose project `family-memories-server`, the folder
`C:\FamilyMemories`, the backup drive `E:` and the scheduled tasks `Family Memories - *` serve the family.

- **Never** start, stop, recreate or exec into the production containers, and never run `docker compose` with
  `C:\FamilyMemories\compose.yml` or the project name `family-memories-server`.
- **Never** read from or write to `C:\FamilyMemories` or `E:`, and never run a script from `C:\FamilyMemories` or
  `infra/home-server/` directly. Test a script on a copy in a temporary folder whose drive, folder and Compose names
  are replaced, and whose `Send-Ping`, scheduler and Compose calls are textually replaced with stubs (tasks §1 rule 5).
  Function mocks are not enough: on 2026-12-13 a mocked `install-tasks.ps1` changed the real scheduled tasks.
- Rehearsals use their own Compose project name, temporary folders and invented photos (T5-402).
- T5-403 (release to the server) is run by the **maintainer**. You only prepare and diagnose.
- If anything you did may have touched the production setup, stop and say so at once.

## 2. Preconditions: stop and report if any fails

Run these and show the results. Do not work around a failure; tell the maintainer what to fix.

1. **Environment** (ADR-002): native Windows 11 with PowerShell 7; `.sh` scripts run with Git Bash
   (`C:\Program Files\Git\bin\bash.exe`), since `bash` in PowerShell can start WSL.
2. `dotnet --version` is in the 10.0.1xx band and not lower than `global.json`; `dotnet tool restore` succeeds.
3. `node --version` is `v24.*`. nvm-windows changes Node for the whole machine, so do not run `nvm use` yourself: put
   the installed Node 24 folder first in `PATH` for your own commands, or ask the maintainer.
4. `docker info` works (Testcontainers and the image checks need it).
5. `git config user.name` and `user.email` are set.
6. The issue is open, and every issue or pull request in "Must be merged first" is closed or merged. Read the issue
   body: its task checklist is the status of record (tasks §1).
7. `git status` is clean. Create the branch from the latest `main`:
   `git fetch origin && git switch -c feat/<issue>-<short-slug> origin/main`.
8. **Slice 1 only:** the HEIC test photo is generated (plan DEC-508, `tests/fixtures/photos/README.md`). A real iPhone
   photo is only ever checked outside the repository, with `check-photo`, and never committed.

## 3. Read before writing code

- `tasks.md` §1 (rules) and the section of this slice, completely.
- Every plan section, decision and risk that the slice's **Traces** lines cite, in
  `docs/specs/005-photo-upload/plan.md`, and the design IDs they name in `docs/architecture/*.md`.
- `spec.md` only for the FR, NFR and AT IDs that the slice traces.
- The SPEC-004 code as the model to follow: endpoints, options, migrations, Problem Details, the session and change
  header (`X-Family-Memories`), the test that lists every route, and the integration test fixtures.

The owning documents decide; this skill only describes how to work. If a document and this skill disagree, follow the
document and tell the maintainer.

## 4. Execute the tasks

Work in order. For each task:

1. **Announce** the task ID and title, and the files it may touch (`Files`). Do not edit files outside that list
   without saying why; a new file inside the plan's scope is allowed, but name it in the report.
2. **Test first** (tasks §1 rule 3): write the test, run it, and show that it **fails for the expected reason** (for
   example HTTP 404 because the route does not exist yet). A compile error or a missing fixture is not the expected
   reason; fix that first. A test that passes before the implementation proves nothing.
3. **Implement** the smallest change that meets the task.
4. **Look up** any library API you are unsure of (Context7 or the official documentation) and record the source for the
   pull request.
5. **Run the Done when check exactly** and show the result. A task is done only when its Done when passes.
6. **Stop and ask the maintainer** when a Done when cannot be met as written, a decision is not covered by the plan,
   or a task would need to change its Done when or Traces. Never edit `spec.md`, `plan.md`, `tasks.md` or a design
   document to make a check pass.

After each task, give a one-line status: task, Done when, result.

**T5-101 is a gate.** If the HEIC photo cannot be decoded inside the production image, stop at once and report: the
plan then switches to Ubuntu's `libheif` (R-502), and the maintainer decides. After T5-101 passes, stop for the
maintainer's review before T5-102.

## 5. Hard rules

- **No real family photo** anywhere (NFR-506). Tests generate their own photos, apart from the HEIC photo of T5-101.
  Names are invented.
- **The repository is public:** no secrets, real domain, addresses or personal data in files, fixtures, commits,
  issues, pull requests, logs or screenshots.
- **Logs name photo IDs only:** never file names, image data or locations (NFR-504, DEC-507).
- **Untrusted files** (plan §5, §6, R-505): the format comes from the first bytes and is passed to Magick.NET
  explicitly; resource limits are set on every read; no file is ever handed to another decoder.
- **Explicit versions only.** Newer majors exist that break this stack (.NET 11 / EF Core 11, TypeScript 7). Decided
  lines: .NET SDK 10.0.1xx, ASP.NET Core and EF Core packages 10.0.x, `Npgsql.EntityFrameworkCore.PostgreSQL` 10.0.x,
  `Magick.NET-Q8-AnyCPU` 15.x, `xunit.v3`, Testcontainers 4.x, TypeScript ~6.0, Vite 8, React 19, react-dropzone 20,
  Node 24. Check the current patch before adding a package.
- **One PostgreSQL image tag**, identical in `infra/compose.dev.yml`, `infra/home-server/compose.yml` and the tests;
  `scripts/verify.sh repository` checks it.
- **C# standards** (Backend Design CON-01 … CON-10): `== false` instead of `!`, braces on every `if`, 120-character
  lines, 4 spaces, naming, member order, custom exceptions only, `try`/`catch` at the smallest scope with the values
  that caused the failure (identifiers only). Comments on their own line, in English.
- **Files:** LF line endings, UTF-8 without BOM (templates such as `classlib` add a BOM; remove it).

## 6. Known pitfalls

- Microsoft Testing Platform reports an error when a test project contains **zero tests**.
- xUnit v3 runs test classes **in parallel**: a test that stops PostgreSQL or uses a photo folder gets its own
  container or folder.
- Windows ignores case in file names and CI (Linux) does not: match the case of every path and import.
- Docker Desktop mounts Windows folders through a slower file system, and may report free space differently (R-504).
  Check what the container sees; do not assume.
- `fetch` reports no upload progress: uploads use `XMLHttpRequest` in `src/api/http-client.ts` (plan §7).
- An iPhone converts HEIC to JPEG when the file picker does not list `image/heic` (plan §7).
- Known flaky test: `Ready_WithDatabaseDown_LogsCarryTraceIdAndNoSecrets` can fail in CI because startup logs arrive
  late. If it fails on a change that does not touch it, rerun the failed job and say so.

## 7. Before committing: stop for review

Run the whole-slice checks and show them:

- `scripts/verify.sh` (all groups) and, when the image or Slice 1 changed, `scripts/verify-image.sh`;
- no CRLF and no BOM in tracked text files (`git ls-files --eol`);
- the diff size without lockfiles and generated migrations
  (`git diff --numstat origin/main -- . ':(exclude)*package-lock.json' ':(exclude)**/Migrations/**'`).
  Above about 600 lines, propose a split by task groups.

Then present a table **task → Done when → result**. List every deviation from `tasks.md`, every new file outside the
`Files` lists, and what is not covered by an automatic test. **Wait for the maintainer's approval.** Do not commit,
push or open a pull request before it.

## 8. After approval

1. Commit with a message such as `feat: <slice summary> (SPEC-005 Slice <n>, #<issue>)`, listing the task IDs in the
   body.
2. Push the branch and open a pull request into **`main`**, in the shape of PR #82: Summary with a per-task table;
   Checks; what is not covered by an automatic test; `Closes #<issue>`.
3. Do not merge, tick issue boxes, close issues or change labels unless the maintainer asks.
