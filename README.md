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
│   │   ├── plan.md                 # v1.0.0, approved (Gate B, issue #9)
│   │   ├── tasks.md                # v1.0.0, approved (Gate C, issue #10)
│   │   └── checklists/
│   │       └── requirements.md     # review checklist; audit complete (issue #7)
│   └── 002-azure-deployment/
│       └── spec.md                 # SPEC-002 v0.1.1, draft; not approved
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
    └── ADR-001-azure-deployment-target.md  # accepted 2026-11-27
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

Production runs on **Microsoft Azure** ([ADR-001](docs/adr/ADR-001-azure-deployment-target.md), replacing the earlier
home self-hosting plan): Azure Static Web Apps for the React frontend, Azure App Service (Linux) for the API, Azure
Database for PostgreSQL Flexible Server, and Azure Key Vault for secrets, provisioned manually in the Azure Portal.
Deployment is specified in [SPEC-002](docs/specs/002-azure-deployment/spec.md) (draft) and is **not** part of the
local foundation. Local development needs no Azure account and no public exposure. No Azure resources exist yet.

## Local development

The supported and verified development environment is **Windows 11 with WSL2 and Ubuntu 24.04 LTS** (plan §2, §7).
Every command below runs in the **Ubuntu shell**, from the repository root unless stated otherwise.

### Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Windows 11 with WSL2 | Ubuntu 24.04 LTS distribution | Clone the repository **inside the WSL file system** (for example `~/src/family-memories`), not under `/mnt/c`: file watching is fast there and line endings stay LF. |
| .NET SDK | **10.0.115** (`global.json`; later 10.0.1xx patches are accepted) | Install from the built-in Ubuntu feed: `sudo apt-get update && sudo apt-get install -y dotnet-sdk-10.0`. |
| Node.js | **24** (`.nvmrc`) with npm | Install with [nvm](https://github.com/nvm-sh/nvm), then run `nvm install` in the repository root. |
| Docker | Docker Engine in Ubuntu (verified), or Docker Desktop with WSL integration (equivalent) | Your user must be able to run `docker info` without `sudo`. |
| Git | Any current version | Configure `user.name`, `user.email` and a credential helper inside Ubuntu. |

### Setup

```bash
dotnet tool restore        # local tools from .config/dotnet-tools.json (dotnet-ef)
nvm install                # Node version from .nvmrc
```

The database, configuration and migration steps are added with Slice 2 (issue #12).

### Start

Added with Slice 3 (API, issue #13) and Slice 4 (frontend, issue #14).

### Stop

Added with Slice 2 (database, issue #12).

### Test

Added with Slice 5 (`scripts/verify.sh` and CI, issue #15).

### Troubleshooting

- **`node` or `npm` resolves to `/mnt/c/...`:** WSL appends the Windows `PATH`, so the Windows Node can run by
  mistake. Load nvm (`nvm use`) and check that `which node npm` points to `~/.nvm/...`.
- **`dotnet --version` is not 10.0.1xx:** another SDK is installed or selected; `global.json` requires the
  10.0.1xx band.

## Implementing a slice with Claude Code

The project skill [`implement-slice`](.claude/skills/implement-slice/SKILL.md) runs one Gate D issue task by task
from [`tasks.md`](docs/specs/001-project-foundation/tasks.md): it checks the environment, writes tests first, proves
each **Done when**, and stops for the maintainer's review before it commits. Start Claude Code in the repository root
inside Ubuntu and run, for example:

```text
/implement-slice 12
```

## Current Milestone 1 state (2026-11-29)

- SPEC-001: v1.2.0 **Approved** by maintainer (2026-11-27, health routes under `/api`, PR #35); v1.1.0 approved
  2026-11-27 (PR #19); v1.0.0 approved 2026-11-11.
- SPEC-002 Azure Deployment: **Draft**; follows SPEC-001.
- `plan.md`: **Approved v1.0.0** by maintainer (2026-11-29, issue #9); Gate B complete. Every technology choice
  is ratified and recorded in its owning design: Windows 11 with WSL2 and Ubuntu 24.04 LTS, PostgreSQL 18 in Docker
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
- `tasks.md`: **Approved v1.0.0** by maintainer (2026-11-29, issue #10); Gate C complete. 38 tasks in five slices;
  implementation starts with Slice 1 (#11).
- Work is tracked in the GitHub milestone *Milestone 1 - Project Foundation (SPEC-001)*; see tracking issue
  [#17](https://github.com/developzoneio/family-memories/issues/17).
