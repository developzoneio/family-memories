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
│   │   ├── plan.md                 # draft v0.1; not approved
│   │   ├── tasks.md                # empty placeholder; deferred until plan approval
│   │   └── checklists/
│   │       └── requirements.md     # approval recorded; audit items remain open
│   └── 002-azure-deployment/
│       └── spec.md                 # SPEC-002 v0.1.1, draft; not approved
├── architecture/
│   ├── backend-design.md           # backend design v1.0.0, approved
│   ├── frontend-design.md          # frontend design v0.5.0, draft; not approved
│   └── technical-design.md         # empty placeholder
├── design/
│   ├── ui-ux-reference.md          # approved mockup reference and provenance
│   └── mockups/                    # approved mockup images (web, mobile browser)
├── product/
│   ├── requirements.md             # product baseline v1.0.0, approved
│   └── sources/
│       └── family-memories-product-evidence.md  # ChatGPT evidence export (source record)
└── adr/
    ├── README.md                   # empty placeholder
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

## Current Milestone 1 state (2026-11-27)

- SPEC-001: v1.2.0 **Approved** by maintainer (2026-11-27, health routes under `/api`, PR #35); v1.1.0 approved
  2026-11-27 (PR #19); v1.0.0 approved 2026-11-11.
- SPEC-002 Azure Deployment: **Draft**; follows SPEC-001.
- `plan.md`: **Draft v0.1**; backend stack aligned with the Backend Design; frontend, OS, local infrastructure and
  CI choices still require reconciliation.
- Product Requirements: **Approved v1.0.0** by maintainer (2026-11-27, issue #2, PR #34).
- Backend Design: **Approved v1.0.0** by maintainer (2026-11-27, issue #3, PR #35).
- Frontend Design: **Draft v0.5.0** (2026-11-29, issue #4), pending maintainer approval; the technology stack
  (including Tailwind CSS 4 with shadcn/ui) was decided in session and the supplied mockup images were confirmed as
  the approved mockup, while the palette values, several screen-level questions and whether the images may be
  committed are still open.
- Technical Design Document: **placeholder file exists but is empty (0 bytes)**; content has not been exported yet.
- `tasks.md`: **Not started** (empty placeholder). Do not implement code from the draft plan.
- Work is tracked in the GitHub milestone *Milestone 1 - Project Foundation (SPEC-001)*; see tracking issue
  [#17](https://github.com/developzoneio/family-memories/issues/17).
