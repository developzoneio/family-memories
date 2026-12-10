---
name: implement-slice
description: Implement one SPEC-001 Gate D issue (#12, #13, #14, #15 or the acceptance issue #16) task by task from docs/specs/001-project-foundation/tasks.md — environment check, test first, Done-when verification, scope control, stop for maintainer review before committing, then the pull request and the issue update. Use when asked to implement, continue or resume a slice issue, for example "/implement-slice 12".
---

# Implement a SPEC-001 slice

You implement **one** slice issue of Milestone 1 by following its tasks in
`docs/specs/001-project-foundation/tasks.md`. The tasks, their order and their **Done when** checks are already
approved by the maintainer (Gate C); your job is to execute them faithfully, prove each one, and stop for review.

Reply to the maintainer in the language they write in. Keep code, comments, commit messages and pull request text
in English.

## 0. Inputs

The argument is the issue number. If it is missing, ask for it.

| Issue | Slice | Tasks | `tasks.md` section | Must be merged first |
|---|---|---|---|---|
| #12 | 2 — Local database | T-201 … T-207 | §4 | #11 |
| #13 | 3 — Backend service | T-301 … T-308 | §5 | #12 |
| #14 | 4 — Responsive frontend | T-401 … T-408 | §6 | #11 |
| #15 | 5 — Verification and CI | T-501 … T-505 | §7 | #11 … #14 |
| #16 | Acceptance | T-601 … T-603 | §8 | #11 … #15 |

If `tasks.md` §2 disagrees with this table, `tasks.md` wins.

## 1. Preconditions — stop and report if any fails

Run these and show the results. Do not work around a failure; tell the maintainer what to fix.

1. **Environment** (plan §7, Technical Design ENV-06, ADR-002): native Windows 11 with PowerShell 7.
2. `dotnet --version` is in the 10.0.1xx band and not lower than `global.json`; `dotnet tool restore` succeeds.
3. `node --version` is `v24.*`. nvm-windows changes Node for the whole machine, so do not run `nvm use` yourself: put the
   installed Node 24 folder (`<nvm root>\v24.*`) first in `PATH` for your own commands, or ask the maintainer.
4. `docker info` works with Docker Desktop (needed by Compose and Testcontainers).
5. `git config user.name` and `user.email` are set.
6. The issue is open, has no `blocked` label, and every issue in "Must be merged first" is closed. Read the issue
   body: its task checklist is the status of record (tasks §1).
7. `git status` is clean. Create the branch from the latest integration branch:
   `git fetch origin && git switch -c feat/<issue>-<short-slug> origin/feature/001-project-foundation`.

## 2. Read before writing code

- `tasks.md` §1 (rules) and the section of this slice, completely.
- Every plan section and design ID that the slice's **Traces** lines cite, in
  `docs/specs/001-project-foundation/plan.md` and `docs/architecture/*.md`. Plan §2 (decisions and version policy)
  and §6 (startup validation versus readiness) matter for every backend slice.
- `spec.md` only for the FR, NFR and AT IDs that the slice traces.

The owning documents decide; this skill only describes how to work. If a document and this skill disagree, follow
the document and tell the maintainer.

## 3. Execute the tasks

Work in dependency order (`Depends on`). For each task:

1. **Announce** the task ID and title, and the files it may touch (`Files`). Do not edit files outside that list
   without saying why; a new file inside the plan's scope is allowed, but name it in the report.
2. **Test-first tasks** (title ends with "(test first)"): write the test, run it, and show that it **fails for the
   expected reason** (for example HTTP 404 because the endpoint does not exist yet). A compile error or a missing
   fixture is not the expected reason; fix that first. A test that passes before the implementation proves nothing.
3. **Implementation tasks:** make the depending tests pass with the smallest change that meets the task.
4. **Documentation checks** ("Confirm in the current documentation …"): look the API up (Context7 or the official
   docs), apply it, and record the source for the pull request.
5. **Run the Done when command exactly** and show the result. A task is done only when its Done when passes.
6. **Stop and ask the maintainer** when a Done when cannot be met as written, a decision is not covered by the plan,
   or a task would need to change its Done when or Traces (tasks §1, rule 6). Never edit `tasks.md`, `plan.md` or a
   design document to make a check pass.

After each task, give a one-line status: task, Done when, result.

## 4. Hard rules

- **Explicit versions only.** Newer majors exist that break this stack: .NET 11 / EF Core 11 packages and TypeScript 7
  are "latest". Always pass a version (`dotnet add package X --version 10.0.x`, `npm install x@^n` within the
  decided major). Decided lines: .NET SDK 10.0.1xx, EF Core and ASP.NET Core packages 10.0.x,
  `Npgsql.EntityFrameworkCore.PostgreSQL` 10.0.x, `xunit.v3` 4.x, Testcontainers 4.x, TypeScript ~6.0, Vite 8,
  React 19, ESLint 10, Node 24. Check the current patch before adding a package.
- **One PostgreSQL image tag** (`postgres:18.x`, default Debian image, never `-alpine` or a floating tag), identical
  in `infra/compose.dev.yml` and the Testcontainers fixture.
- **Scope:** only the two health endpoints exist in the production API; nothing that SPEC-001 §8 excludes
  (authentication, families, invitations, media, albums, timeline, Azure provisioning or deployment).
- **No secrets or personal data** in tracked files, fixtures, logs or screenshots; `.env` stays untracked.
- **C# standards** (Backend Design CON-01 … CON-10): `== false` instead of `!`, braces on every `if`, 120-character
  lines, 4 spaces, naming, member order, custom exceptions only, `try`/`catch` at the smallest scope with the values
  that caused the failure (identifiers only, never personal data). Comments on their own line, in English.
- **No undocumented prerequisites:** do not install global tools or templates; use the local tool manifest and
  project files.
- **Files:** LF line endings, UTF-8 without BOM (templates such as `classlib` add a BOM; remove it).

## 5. Known pitfalls (learned in Slice 1)

- Microsoft Testing Platform reports an error when a test project contains **zero tests**.
- xUnit v3 runs test classes **in parallel**: a test that stops or restarts PostgreSQL uses its own container, never
  the shared one (T-202).
- `dotnet new tool-manifest` on .NET 10 writes `dotnet-tools.json` at the root; this repository keeps it in
  `.config/`.
- A probe must fail for the reason it tests: Vite 8 refuses a second dev server in the same project before it checks
  the port, so test `strictPort` with another process holding the port.
- `src/backend/FamilyMemories.Api/Properties/launchSettings.json` still has template ports until **T-308** fixes it.
- `bash` in PowerShell can start WSL; run `.sh` scripts with Git Bash (`C:\Program Files\Git\bin\bash.exe`).
- Windows ignores case in file names and CI does not: match the case of every import path.

## 6. Before committing — stop for review

Run the whole-slice checks and show them:

- `dotnet build FamilyMemories.slnx` with 0 warnings, `dotnet format FamilyMemories.slnx --verify-no-changes`,
  `dotnet test` (once tests exist);
- in `src/frontend`, if touched: `npm ci`, `npm run lint`, `npm run format:check`, `npm run typecheck`,
  `npm run build`, `npm test`, `npm run e2e` (once they exist);
- no CRLF and no BOM in tracked text files (`git ls-files --eol`);
- the diff size without lockfiles and generated migrations
  (`git diff --numstat origin/feature/001-project-foundation -- . ':(exclude)*package-lock.json' ':(exclude)**/Migrations/**'`).
  Above about 600 lines, propose a split by task groups (tasks §1, rule 5).

Then present a table **task → Done when → result**, list every deviation from `tasks.md` and every new file outside
the `Files` lists, and **wait for the maintainer's approval**. Do not commit, push or open a pull request before it.

## 7. After approval

1. Commit with a message such as `feat: <slice summary> (Slice <n>, #<issue>)`, listing the task IDs in the body.
2. Push the branch and open a pull request into **`feature/001-project-foundation`** (never `main`) with these
   sections: Summary (issue and task range); a per-task table with files and the Done when result; Notes for review
   (deviations, documentation sources, decisions taken); Size; `Refs #<issue>`.
3. Do not merge unless the maintainer asks.
4. After the maintainer merges: tick the slice's tasks in the issue body, close the issue as completed with a comment
   naming the pull request and merge commit (a pull request into the feature branch does not close issues
   automatically), and remove the `blocked` label from the issues that `tasks.md` §2 now unblocks — tell the
   maintainer before changing labels.
