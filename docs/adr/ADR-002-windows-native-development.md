# ADR-002 — Supported development environment: native Windows 11 (replaces WSL2)

> **Status:** Accepted — project maintainer, 2026-12-10 (decision stated in session; confirmed by merging its pull
> request)  
> **Date:** 2026-12-10  
> **Deciders:** Project maintainer  
> **Supersedes:** the WSL2 choice of SPEC-001 OQ-003 (2026-11-29, issue #6) in `plan.md` §2 and §7 and Technical
> Design ENV-01 and ENV-06  
> **Affects:** `plan.md` (§2, §4, §7, §11), Technical Design (§7, §10), SPEC-001 (§11 only), `tasks.md`, `README.md`,
> the `implement-slice` skill

## Context

On 2026-11-29 the maintainer chose Windows 11 with WSL2 and Ubuntu 24.04 LTS as the one supported development
environment, so that local work matches the Linux CI runner and Azure App Service on Linux.

In practice the maintainer's tools run on Windows, and moving between Windows and WSL2 interrupts the work. The
maintainer decided to work directly on Windows.

Slices 1 to 3 were checked on native Windows 11 on 2026-12-10 before this decision: the solution builds with 0
warnings, all 15 integration tests pass with Docker Desktop, the baseline migration applies, both health endpoints
answer 200, and the frontend lint, format, typecheck and build checks pass. `.gitattributes` keeps every text file LF.

This decision reverses an approved one (ADR-T1) and changes several owning documents (ADR-T2).

## Decision

1. The supported and verified development environment is **native Windows 11**: PowerShell 7, Docker Desktop, the .NET
   SDK and Node installed on Windows, and Git for Windows. The repository is cloned on a Windows drive.
2. `scripts/verify.sh` stays the single verification script. On Windows it runs in **Git Bash**, so the same file
   works on the CI runner; no `verify.ps1` is added.
3. **CI stays on Ubuntu runners** and production stays on Linux (ADR-001). CI is the check for Linux behavior.
4. WSL2, macOS and Linux are no longer verified for local development. They may work.

## Consequences

**Positive**

- One environment for the editor, terminal, browser and tools; no second copy of the repository or the database.

**Negative / risks**

- **Case-sensitive paths.** Windows ignores case in file names, so a wrong-case import passes locally and fails on
  Linux. CI detects it.
- **Differences in shell and file system** between Windows and CI can hide a failure until the pull request runs.
- **Several SDKs on one machine.** `global.json` selects the .NET SDK, but nvm-windows changes the Node version for
  the whole machine.

**Options considered**

- *Keep WSL2:* matches CI best, but the maintainer found the switching too disruptive.
- *Support both:* doubles the acceptance work (AT-001) for a project with one developer.

## Follow-up

- AT-001 (issue #16) is verified on native Windows 11.
- `scripts/verify.sh` (issue #15) must run in Git Bash and on the Ubuntu runner.

## References

- Original decision: [issue #6](https://github.com/developzoneio/family-memories/issues/6) (SPEC-001 OQ-003).
- [ADR-001](ADR-001-azure-deployment-target.md): production on Linux in Azure.
