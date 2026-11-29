# Family Memories — SDD Document Register & Generation Checklist

> **Document ID:** SDD-REG-001  
> **Version:** 1.15.0  
> **Last updated:** 2026-11-29  
> **Owner:** Project maintainer  
> **Status:** Active — Step 2 reconciled (Reviewed with Open Gaps)  
> **Canonical repository path:** `docs/SDD-DOCUMENT-REGISTER.md`

## 1. Purpose and rules

This document is the **single inventory and generation checklist** for Family Memories' Spec-Driven Development (SDD) artifacts. It answers:

1. Which documents **exist as actual files**?
2. Which documents are **approved, draft, outdated, or missing**?
3. Which documents must be created or reviewed **before the next SDD phase**?
4. How must ChatGPT and Codex CLI update the inventory whenever they generate, rename, approve, or supersede a document?

**Critical distinction:** Prior ChatGPT design discussions are not automatically repository documents. For this review, the actual remote GitHub branch `feature/001-project-foundation` was inspected on 2026-11-11. The file inventory below distinguishes nonempty Markdown content, zero-byte placeholders, and genuinely missing files. Content in earlier chat summaries does not prove that the detailed design has been exported or fully verified. The local working tree was not inspected.

### Document lifecycle

- **File presence:** `Exists (GitHub; content)` / `Placeholder (0 bytes)` / `Missing` / `Chat only`.
- **Review state:** `Approved` / `Draft` / `Pending review` / `Not started` / `N/A` / `Superseded`.
- **Repository state:** inspected on remote GitHub branch `feature/001-project-foundation` as of 2026-11-11; local checkout remains unverified.
- Approval is a **human decision**; generating a document does not approve it.
- A required file must not be marked `Exists` solely because its name is listed in a plan.
- Keep document **status**, **version**, and **last-updated date** in sync with this register. Record discrepancies transparently until resolved.

## 2. Current artifact inventory (as of 2026-11-11)

### A. SDD governance and Milestone 1

| ID | Document | Intended repository path | File presence | Review state | Notes / next action |
|---|---|---|---|---|---|
| GOV-001 | Project SDD README | `README.md` | Exists (GitHub; content) | Active — references aligned | Document tree and Milestone 1 state synchronized with this register (2026-11-26, issue #1); GAP-01/GAP-02 closed. |
| GOV-003 | Docs navigation page | `docs/README.md` | Exists (GitHub; content) | Active — navigation only | Rewritten as a link index with no status of its own; points to this register (2026-11-26, issue #1). |
| GOV-002 | **SDD Document Register** | `docs/SDD-DOCUMENT-REGISTER.md` | Exists (GitHub; content) | Active — Step 2 reviewed | This register records DR-001/DR-002 and open gaps; it is not proof that underlying designs were reconciled in full. |
| SDD-001 | SPEC-001 requirements | `docs/specs/001-project-foundation/spec.md` | Exists (GitHub; content) | **Approved v1.2.0 (2026-11-27, PR #35 merge); v1.1.0 approved 2026-11-27 (PR #19); v1.0.0 approved 2026-11-11** | Checklist audit complete 2026-11-29 (SDD-002, issue #7). 2026-11-26 administrative fix (branch name, approval checkbox). 2026-11-27 v1.1.0: deployment target changed to Azure per ADR-001 (§2, FR-014, §8, AT-011); confirmed by merging PR #19 (2026-11-27). 2026-11-27 **v1.2.0 approved** (issue #3, PR #35): health routes moved to `/api/health/live` and `/api/health/ready` (US-002, FR-003, FR-004, §7). 2026-11-29 administrative (issue #6): OQ-003 … OQ-005 in §11 marked resolved; no requirement or version change. 2026-11-29 administrative (issue #7): OQ-001 and OQ-002 in §11 marked resolved, found during the checklist audit; no requirement or version change. |
| SDD-002 | SPEC-001 review checklist | `docs/specs/001-project-foundation/checklists/requirements.md` | Exists (GitHub; content) | **Audit complete — 2026-11-29 (issue #7)**; all nine criteria attested with evidence, no exceptions | Individual unchecked attestations are not approved by implication. Next-artifact path corrected to `docs/specs/` (2026-11-26). 2026-11-29 (issue #7): each criterion ticked with section and ID evidence; criterion 3 judged as traceability (every FR/NFR mapped to an AT), not test depth; criterion 7 attests reconciliation only, plan ratification stays with issue #9; maintainer re-confirmed the scope of SPEC-001 v1.2.0. |
| SDD-003 | SPEC-001 technical plan | `docs/specs/001-project-foundation/plan.md` | Exists (GitHub; content) | **Approved v1.0.0 — maintainer, 2026-11-29 (stated in session; issue #9)** | Gate B exit. 2026-11-26: only the section 4 repository tree was corrected to place SDD documents under `docs/` (DR-001); no technology or scope change. 2026-11-27 (issue #3): backend rows of section 2 marked Decided per the Backend Design, PostgreSQL 18, Clean Architecture project tree, `/api/health/*` routes; the plan itself remains a draft. 2026-11-29 (issue #4): frontend rows of section 2 aligned with the draft Frontend Design (React, TypeScript 6.0, Vite 8, Tailwind CSS 4 with shadcn/ui, Vitest / Testing Library / Playwright, ESLint with Prettier and Node 24 decided in session; the Frontend Design is approved v1.0.0), and OQ-002 updated; no scope change. 2026-11-29 (issue #5): OQ-001 resolved by the approved Technical Design. 2026-11-29 (issue #6): the maintainer decided OQ-003 (Windows 11 with WSL2, Ubuntu 24.04 LTS), OQ-004 (PostgreSQL 18 in Docker Compose, native toolchains) and OQ-005 (GitHub Actions); section 2 rows marked Decided, `verify.ps1` dropped, `.gitattributes` proposed, section 7 workflow set in WSL2; the plan itself remains a draft. 2026-11-29 (issue #9): every technology choice ratified by the maintainer in seven groups and confirmed in its owner (Backend Design v1.1.0, Frontend Design v1.1.0, Technical Design v1.2.0, source `PLAN-001 (#9)`); section 2 rewritten with owner IDs; xUnit v3 and Testcontainers locally and in CI (no service container); startup validation versus readiness (section 6); version policy (`global.json`, `.config/dotnet-tools.json`, `.nvmrc`, npm, exact Debian PostgreSQL tag); ports 5173 (`strictPort`), 5080 (HTTP on loopback), 5432; `.slnx` and IntegrationTests only; deferred decisions listed; approval gate completed; approved as v1.0.0. |
| SDD-004 | SPEC-001 implementation tasks | `docs/specs/001-project-foundation/tasks.md` | Exists (content) | **Approved v1.0.0 — maintainer, 2026-11-29 (stated in session; issue #10)** | Gate C exit. 38 tasks (T-101 … T-603) in five slices (#11 … #15) and the acceptance issue (#16), each with dependencies, files, a command-checkable Done when and traces to FR / NFR / AT; test first for behavior (9 test tasks); one issue and one pull request per slice; status tracked only in the slice issues; change rules in tasks §1. Checked by script: fields, IDs, no dependency cycle, no later-slice dependency, coverage of every FR, NFR and AT, test-first order, plan "verify" items, paths. |
| SDD-005 | Implementation verification report | `docs/specs/001-project-foundation/verification.md` | **Missing** | Not started | Deferred until implementation and acceptance evidence exist. |
| ADR-000 | ADR folder README / policy | `docs/adr/README.md` | Exists (content) | **Approved v1.0.0 — maintainer, 2026-11-29 (stated in session)** | ADR policy written 2026-11-29 (GAP-10, issue #8): single location `docs/adr/` (tools that default elsewhere, such as `.specs/_adr/`, are redirected); an ADR is required only for triggers ADR-T1 (supersedes an approved decision), ADR-T2 (several owning documents, or no owner) and ADR-T3 (costly to reverse, options weighed); other choices stay in their owning document and SDD process decisions stay as DR rows in Section 7; `ADR-NNN-kebab-title.md`, numbers never reused; Proposed / Accepted / Superseded / Deprecated / Rejected; Accepted ADRs immutable except listed administrative edits; template and index. |
| ADR-001 | ADR-001 Azure deployment target | `docs/adr/ADR-001-azure-deployment-target.md` | Exists (content) | **Accepted — maintainer, 2026-11-27** | Azure replaces home self-hosting; App Service + Static Web Apps + PostgreSQL Flexible Server + Key Vault; manual Portal provisioning. Rationale section awaits maintainer input. |
| SDD-101 | SPEC-002 Azure Deployment requirements | `docs/specs/002-azure-deployment/spec.md` | Exists (content) | **Draft v0.1.1 — not approved** | Depends on SPEC-001 implementation. Open questions OQ-201 … OQ-208; OQ-209 (health routes) resolved 2026-11-27 by moving them under `/api` (issue #3). |

### B. Product, frontend and backend design sources

| ID | Document | Intended repository path | File presence | Review state | Why it matters |
|---|---|---|---|---|---|
| DES-001 | Product Requirements / Product Scope baseline | `docs/product/requirements.md` | Exists (content) | **Approved v1.0.0 — maintainer, 2026-11-27 (PR #34)**; v1.0.1 correction (QLT-07) approved 2026-11-27 (PR #35) | Baseline drafted and approved 2026-11-27 (issue #2) from the ChatGPT product-evidence export (DES-006; partial coverage), approved/accepted repository documents and maintainer decisions in session (one family per deployment, Admin/Member roles, invite links, photos only for now, content kept after a member leaves, comments and reactions, JPEG/PNG/HEIC up to 25 MB, Vietnamese translation-ready UI, no sharing outside the family, notifications and search, up to 50 members and ~10,000 photos a year, milestones M3 auth → M4 upload → M5 timeline → M6 albums → M7 download). Every statement labeled Confirmed, Proposal or Open; 17 open questions (OQ-P01 … OQ-P17): 3 resolved, 9 partly resolved, 5 not started (OQ-P01, OQ-P07, OQ-P08, OQ-P15, OQ-P16). GAP-08 closed by this approval. |
| DES-006 | Product-evidence export (source for DES-001) | `docs/product/sources/family-memories-product-evidence.md` | Exists (content) | Source record — not a requirements document | ChatGPT export dated 2026-11-27 with verbatim maintainer quotes and evidence IDs (PRD-A01 …). ChatGPT could not read the full chat archive; its Confirmed items rest on excerpts. Contains no family member personal data. Kept as provenance; do not edit except to add later evidence passes. |
| DES-002 | **Backend Design** | `docs/architecture/backend-design.md` | Exists (content) | **Approved v1.0.0 — maintainer, 2026-11-27 (PR #35)**; v1.1.0 (2026-11-29, issue #9) confirms the Milestone 1 proposals ratified with the plan | Written and approved 2026-11-27 (issue #3) from maintainer decisions in session: .NET 10 LTS, PostgreSQL 18, EF Core 10 with explicit migrations, Clean Architecture, ASP.NET Core Identity, `/api/health/*`; maintainer coding standards adopted as project rules. The earlier ChatGPT Backend Design sessions were not recovered and are replaced by this document. Open questions OQ-B01 … OQ-B08 (OQ-B09 resolved). GAP-03, GAP-06 and GAP-12 closed by this approval. |
| DES-003 | **Frontend Design** | `docs/architecture/frontend-design.md` | Exists (content) | **Approved v1.0.0 — maintainer, 2026-11-29 (stated in session; carried by PR #36)**; v1.1.0 (2026-11-29, issue #9) confirms the Milestone 1 proposals ratified with the plan | Written and approved 2026-11-29 (issue #4) from the mockup images and original technology proposal supplied by the maintainer, the approved Product Requirements, the Backend Design, ADR-001 and SPEC-001. Decided by the maintainer in session: React 19, TypeScript ~6.0 (typescript-eslint does not support 7), Vite 8, Tailwind CSS 4 with shadcn/ui and Lucide, React Router 8, i18next, Vitest / Testing Library / Playwright, ESLint with Prettier, self-hosted Fontsource fonts and Node 24; the project structure under `src/frontend/`; design tokens sampled from the mockup and contrast-checked; Home as the feed and Timeline as a separate page, the label "Thành viên", and the Tablet class using the mobile pattern. The earlier ChatGPT Frontend Design session was not recovered; its technology proposal is quoted in Appendix A. Seven mockup-versus-requirements differences are decided in the milestone specifications. Open questions OQ-F05 … OQ-F08, OQ-F10 and OQ-F12 … OQ-F15 move to the specifications named in its Section 15. GAP-04 closed by this approval. |
| DES-004 | **Technical Design Document (TDD)** | `docs/architecture/technical-design.md` | Exists (content) | **Approved v1.0.0 — maintainer, 2026-11-29 (stated in session)**; v1.2.0 (2026-11-29, issue #9) confirms the Milestone 1 proposals ratified with the plan | Written from scratch on 2026-11-29 (issue #5) at the maintainer's request: the original ChatGPT Technical Design Document of 2026-10-30 (DES-006 PRD-J01) was not supplied or recovered, so this document replaces it and carries nothing over. It is a system-level overview that links to the owning documents rather than repeating them (maintainer choice in session): system context, decision ownership, milestone map, environments and cross-cutting rules. Its Section 6 records the **Milestone 1 boundary agreement** (SPEC-001 OQ-001): Milestone 1 is exactly SPEC-001 §8, with no authentication or family management (both M3), no discrepancy with the approved designs and no additional specification needed. Open questions OQ-T01 … OQ-T04; OQ-T01 is new and partly resolved: the maintainer decided that existing family photos must be imported (BND-06), in their own milestone after M7 (MIL-10, provisionally M8), with sources, volume and dates still open; the Product Requirements should record this in their next revision. Approved v1.0.0 with no content change from the draft; **GAP-05 closed by this approval**. v1.1.0 (2026-11-29, issue #6) only synchronizes ENV-01, ENV-02, ENV-06, OWN-01g and OQ-T02 with the decisions recorded in `plan.md`; no new decision. |
| DES-005 | UI/UX mockup specification or references | `docs/design/ui-ux-reference.md` | Exists (content; two mockup images in `docs/design/mockups/`) | **Reference record v1.0.0** — mockup approved by the maintainer 2026-11-10 (chat); images identified and committed 2026-11-29 | The maintainer supplied the web and mobile-browser images in session on 2026-11-29, confirmed they are the mockup approved on 2026-11-10 and approved committing them to this public repository. The record holds provenance, file list, content review and usage rules; the design itself is in the [Frontend Design](architecture/frontend-design.md). Closes the first half of GAP-10 (issue #8); Product Requirements UX-02 and OQ-P16 still say the location is unknown and can be updated in the next revision of that document. Do not invent or regenerate a mockup. |

**Confirmed from prior project discussions, not from files:** React frontend, medium scale, family-scoped privacy, manual image upload, support for original and optimized image renditions. The development environment (Windows 11 with WSL2, Ubuntu 24.04 LTS), local infrastructure (PostgreSQL in Docker Compose, native toolchains) and CI provider (GitHub Actions) were decided by the maintainer on 2026-11-29 and are recorded in `plan.md` (issue #6), not settled by this register (backend version and database engine were decided in the approved Backend Design; the frontend toolchain, including the UI library, is decided in the approved [Frontend Design](architecture/frontend-design.md)). The earlier "home self-hosting" decision is **superseded by ADR-001 (Azure, 2026-11-27)**. Product-level decisions, with their sources and open questions, are now recorded in the draft [Product Requirements baseline](product/requirements.md) (DES-001).

### Snapshot / status counts (remote GitHub branch, 2026-11-11)

- **19 tracked files** on `feature/001-project-foundation` after the Product Requirements change (issue #2): **19 nonempty** (README, docs/README, Document Register, SPEC-001, plan, tasks, checklist, ADR policy, ADR-001, SPEC-002, Product Requirements, product-evidence export, Backend Design, Frontend Design, Technical Design, UI/UX reference, two mockup images, .gitignore) and **no zero-byte placeholder**. Counts include the Backend Design change (issue #3), the Frontend Design (issue #4), the Technical Design draft (issue #5), the ADR policy (issue #8) and the tasks (issue #10).
- **1 accepted ADR** (ADR-001 Azure deployment target) and **1 draft specification** (SPEC-002, not approved).
- **1 approved requirements specification** (SPEC-001 v1.1.0; approval recorded; current version v1.2.0, approved 2026-11-27; review checklist audit complete 2026-11-29, issue #7).
- **1 approved technical plan** (`plan.md` v1.0.0, approved 2026-11-29, issue #9; Gate B complete).
- **1 approved product baseline** (Product Requirements v1.0.0, approved 2026-11-27).
- **1 approved backend design** (Backend Design v1.0.0, approved 2026-11-27).
- **1 approved frontend design** (Frontend Design v1.0.0, approved 2026-11-29).
- **1 approved technical design** (Technical Design v1.0.0, approved 2026-11-29; no empty architecture source file remains); the approved UI/UX mockup images are now stored in `docs/design/mockups/` with a provenance record (DES-005, issue #8).
- **1 approved task breakdown** (`tasks.md` v1.0.0, issue #10) and **1 missing verification report**; ADRs are conditional (policy in `docs/adr/README.md`, ADR-000) and one ADR exists (ADR-001).
- **Phase 1 — Foundation Inventory / Step 2: Document Reconciliation**: **Completed — Reviewed with Open Gaps**, approved by project maintainer on 2026-11-11. No gaps closed by this review.
- **2026-11-26:** GAP-01 and GAP-02 closed by issue #1 (documentation paths and status metadata only). GAP-03 … GAP-11 remain open.
- **2026-11-27:** GAP-08 closed by issue #2 (Product Requirements baseline v1.0.0 approved).
- **2026-11-27:** GAP-03, GAP-06 and GAP-12 closed by issue #3 (Backend Design v1.0.0 and SPEC-001 v1.2.0 approved).
- **2026-11-29:** Frontend Design draft (v0.1.0; v0.2.0 with the recovered technology proposal; v0.3.0 with the accepted library list; v0.3.1 with the mockup confirmed as approved; v0.4.0 with the project structure; v0.5.0 with the colors, spacing, navigation and tablet decisions); the mockup images and their reference record were committed (DES-005, first half of GAP-10, issue #8) written for issue #4; the maintainer approved Frontend Design v1.0.0 on 2026-11-29 and GAP-04 was closed.
- **2026-11-29:** Technical Design (DES-004, issue #5) written from scratch because the original TDD was not recovered (draft v0.1.0) and approved by the maintainer as v1.0.0; its Section 6 records the Milestone 1 boundary agreement (SPEC-001 OQ-001) and GAP-05 was closed.
- **2026-11-29:** GAP-07 closed by issue #6: development environment (Windows 11 with WSL2, Ubuntu 24.04 LTS), local infrastructure (PostgreSQL in Docker Compose, native toolchains) and CI (GitHub Actions) decided by the maintainer and recorded in `plan.md`; all SPEC-001 open questions OQ-001 … OQ-005 are now resolved.
- **2026-11-29:** GAP-09 closed by issue #7: the SPEC-001 review checklist audit attested all nine criteria with evidence and no exceptions; the maintainer re-confirmed the scope of SPEC-001 v1.2.0.
- **2026-11-29:** Gate C complete (issue #10): `tasks.md` approved as v1.0.0 with 38 tasks; Gate D starts with Slice 1 (#11).
- **2026-11-29:** Gate B complete (issue #9): `plan.md` approved as v1.0.0 after the maintainer ratified every technology choice in seven groups; the designs record them as Confirmed (Backend Design v1.1.0, Frontend Design v1.1.0, Technical Design v1.2.0).
- **2026-11-29:** GAP-10 closed by issue #8: the UI/UX mockup reference was recorded earlier (DES-005), and the conditional ADR policy is written in `docs/adr/README.md` (ADR-000).

## 3. Milestone 1 readiness checklist

### Gate A — Requirements (Specify / Approve)

- [x] Generate SPEC-001 functional and nonfunctional requirements with acceptance tests.
- [x] Maintainer approves SPEC-001 in chat (2026-11-11).
- [x] Update the generated `spec.md` approval metadata and review checklist without changing substantive scope. (Git commit still unverified.)
- [x] Confirm SPEC-001, review checklist, README, and this register exist on the inspected remote feature branch (2026-11-11; local checkout not reviewed).

### Gate B — Architecture (Plan)

- [x] Generate `docs/architecture/backend-design.md` from the prior approved Backend Design decisions; label any inferred choices as proposals. Done 2026-11-27 (issue #3): the earlier sessions were not recoverable, so the maintainer decided the backend afresh; Backend Design v1.0.0 approved.
- [x] Generate `docs/architecture/frontend-design.md` from prior Frontend Design decisions and approved mockup context. Done 2026-11-29 (issue #4): the earlier ChatGPT session as a whole was not recoverable, so the maintainer supplied the approved mockup images and the original technology proposal, decided the rest in session, and approved Frontend Design v1.0.0.
- [x] Generate `docs/architecture/technical-design.md` or explicitly document where the Milestone 1 TDD decisions are captured. Done 2026-11-29 (issue #5): the original TDD was not recovered, so the document was written from scratch as a system-level overview whose Section 4 maps every decision to its owning document; Technical Design v1.0.0 approved.
- [x] Reconcile scope conflict (SPEC-001 foundation versus any broader Milestone 1 in the TDD). Done 2026-11-29 (issue #5): agreement in Technical Design Section 6, approved v1.0.0: Milestone 1 is exactly SPEC-001 §8, no discrepancy, no additional specification. SPEC-001 OQ-001 resolved; GAP-05 closed.
- [x] Resolve or explicitly approve assumptions for SPEC-001 open questions **OQ-001 … OQ-005**: scope, backend stack, primary development OS, local infrastructure, CI. Done 2026-11-29: OQ-001 by the Technical Design (issue #5), OQ-002 by the Backend and Frontend Designs (issues #3, #4), OQ-003 … OQ-005 by maintainer decisions recorded in `plan.md` (issue #6).
- [x] Decide the health route mapping between SPEC-001 `/health/*` and the Static Web Apps `/api/*` proxy (SPEC-002 OQ-209, GAP-12). Decided 2026-11-27: `/api/health/*` (SPEC-001 v1.2.0, issue #3).
- [x] Review and finalize `docs/specs/001-project-foundation/plan.md` against the above design files. Done 2026-11-29 (issue #9): every section 2 row cites its owner IDs, and the proposals Milestone 1 needs were ratified in seven groups and confirmed in their owners.
- [x] Maintainer approves `plan.md` and records date/version. Approved v1.0.0 on 2026-11-29 (stated in session, issue #9). **Gate B complete.**

### Gate C — Task planning (Tasks)

- [x] Generate `docs/specs/001-project-foundation/tasks.md` from the **approved** plan. Done 2026-11-29 (issue #10): 38 tasks, approved v1.0.0.
- [x] Ensure each executable task traces to an FR/NFR and/or AT ID. Every task has a Traces line; tasks §9 maps each FR-001 … FR-014, NFR-001 … NFR-006 and AT-001 … AT-011 to its tasks (checked by script).
- [x] Verify dependencies and task order; do not add features excluded from SPEC-001. No cycle, no dependency on a later slice, test tasks before their implementation; the only matches for excluded features are prohibitions and placeholders (checked by script and review). **Gate C complete.**

### Gate D — Implementation and acceptance

- [ ] Implement the foundation using the approved plan and tasks.
- [ ] Run/document acceptance scenarios **AT-001 … AT-011**.
- [ ] Generate `verification.md` with pass/fail evidence and remaining gaps.
- [ ] Review/merge changes after checks pass and update this register.

**SDD implementation gate:** **D — Implementation and acceptance**. Gate C is complete: `tasks.md` v1.0.0 was approved on 2026-11-29 (issue #10). Implementation follows the slices in order, starting with Slice 1 (#11); each slice is one issue and one pull request.

## 4. Dependencies between documents

```text
Prior design decisions in chat
        │
        ├── [Approved] Backend Design file ───┐
        ├── [Approved] Frontend Design file ──┼──> Reconciled into plan.md
        └── [Approved] TDD file ──────────────┘              │
                                                            v
[Approved (recorded)] SPEC-001 spec.md ─────────> [Approved] plan.md v1.0.0 (issue #9)
                                                            │
                                                            v
                                                       tasks.md v1.0.0 (approved, issue #10)
                                                            │
                                                            v
                                                 Implementation + tests
                                                            │
                                                            v
                                                 verification.md (missing)

Every new document/update ─────────> update this register in the same change
```

The register is the inventory, **not** a replacement for the full content of missing architecture documents.

## 5. Mandatory update procedure — ChatGPT and Codex CLI

When **any** project document is generated, imported, renamed, approved, revised materially, or superseded:

1. **Verify the actual file exists** at its canonical repository path (or record that it exists only as a generated chat attachment awaiting copy).
2. **Add or update one row** in Section 2. Use a stable ID; include path, file presence, approval state and follow-up.
3. **Update the corresponding checkbox(es)** in Section 3. Only check tasks whose result was actually verified.
4. **Update metadata** at the top of this register: version and last-updated date. Add a concise entry to Section 8.
5. **Keep counts in Section 2 accurate**; do not imply a file is committed unless Git actually confirms it.
6. **Commit register updates in the same Git commit/PR** as the document change. Where possible, link reviewers to both.
7. For **source-code-only changes**, no register update is required unless document status, planned scope or acceptance evidence changed.

> **Automation limit:** This Markdown file cannot self-update when the Git repository changes. ChatGPT will update it when we create documents **in a session where the latest register is supplied or accessible**. Codex CLI can update it when instructed to do so (for example via the prompt below, or a repository-level `AGENTS.md` policy). No watcher or Git hook has been installed by this file.

### Reusable Codex CLI instruction

Copy the following into Codex CLI when performing documentation work:

```text
Read docs/SDD-DOCUMENT-REGISTER.md first.
Scan the repository to verify which referenced files actually exist.
Treat the register as an inventory, not as evidence that missing files exist.
Perform the requested document work only within the current approved SDD gate.
Whenever you create, revise, rename, or approve a document, update
  docs/SDD-DOCUMENT-REGISTER.md in the same change:
  - file presence, canonical path, review/approval state and version
  - Milestone 1 checklist and dependency blockers
  - status counts, last-updated date and change history
Do not mark documents Approved without explicit maintainer approval.
Do not assume previous ChatGPT sessions are available in this repository.
Do not start implementation until plan.md is approved and tasks.md is prepared.
Report missing inputs and contradictions instead of fabricating design decisions.
```

## 6. Next recommended documentation sequence

1. **Export Backend Design** into `docs/architecture/backend-design.md` (use prior conversation material or a supplied review copy; distinguish confirmed decisions from proposals).
2. **Frontend Design** (`docs/architecture/frontend-design.md`) — done: approved v1.0.0 by the maintainer on 2026-11-29 (issue #4).
3. **Technical Design Document** (`docs/architecture/technical-design.md`) — done: written from scratch because the original was not recovered, and approved v1.0.0 by the maintainer on 2026-11-29 (issue #5); GAP-05 closed.
4. **Resolve OQ-001 … OQ-005; revise and approve `plan.md`** without changing the approved requirements inadvertently. OQ-001 … OQ-005 resolved 2026-11-29 (issues #3 … #6); `plan.md` approved v1.0.0 on 2026-11-29 (issue #9).
5. **Generate `tasks.md`** — done: approved v1.0.0 on 2026-11-29 (issue #10). Then implement slice by slice (#11 … #15) and capture the acceptance evidence (#16).

This sequence avoids instructing Codex to reconcile against nonexistent local files.

## 7. Phase 1 — Foundation Inventory, Step 2: Document Reconciliation

> **Final review status:** **Completed — Reviewed with Open Gaps**  
> **Approval date:** 2026-11-11  
> **Approved by:** Project maintainer (explicit approval in chat)  
> **Scope:** Documentation inventory, classification, inconsistencies, canonical mapping, reconciliation matrix and remaining gaps  
> **Review-only outcome:** No technical plan approval, no implementation, no Constitution Review; every remaining gap stays **Open**.

### Decision record (recorded in GitHub through this register)

DR rows record SDD process and documentation-governance decisions. Architecture and technical decisions that need durable rationale are ADRs in `docs/adr/`; a DR row for such a decision only points to its ADR, as DR-003 does (ADR policy, [`docs/adr/README.md`](adr/README.md) Section 3).

| Decision ID | Decision | State | Evidence / constraint |
|---|---|---|---|
| DR-001 | `docs/specs/` is the canonical directory for SPEC-001 and related SDD artifacts | Approved — 2026-11-11 | Explicit maintainer selection in chat; files already exist under `docs/specs/001-project-foundation/`. Other files with stale links are not automatically corrected. |
| DR-002 | Close Phase 1 / Step 2 **at review level**, with all Remaining Gaps preserved | Approved — 2026-11-11 | Explicit maintainer approval in chat; not equivalent to approving the technical plan, resolving design uncertainty or authorizing further phases. |
| DR-003 | Microsoft Azure replaces home self-hosting as the production target; deployment specified in SPEC-002 | Accepted — 2026-11-27 | Explicit maintainer decision in session; recorded as [ADR-001](adr/ADR-001-azure-deployment-target.md). |

### Document Reconciliation Matrix

| ID | Document | GitHub evidence | Review classification | Outstanding action |
|---|---|---|---|---|
| DOC-01 | Product Requirements | `docs/product/requirements.md` (content) | Approved v1.0.0 (2026-11-27, PR #34) | Carry the remaining open questions (OQ-P01 … OQ-P17) into the milestone specifications they affect |
| DOC-02 | Backend Design | `docs/architecture/backend-design.md` (content) | Approved v1.0.0 (2026-11-27, PR #35) | Carry OQ-B01 … OQ-B08 into the specifications that decide them |
| DOC-03 | Frontend Design | `docs/architecture/frontend-design.md` (content) | Approved v1.0.0 (2026-11-29) | Carry OQ-F05 … OQ-F08, OQ-F10 and OQ-F12 … OQ-F15 into the specifications that decide them |
| DOC-04 | Technical Design | `docs/architecture/technical-design.md` (content) | Approved v1.0.0 (2026-11-29, issue #5); original TDD not recovered and replaced | Carry OQ-T01 … OQ-T04 to the milestone, issue or document named in its Section 10; record the photo-import decision (BND-06) in the next Product Requirements revision |
| DOC-05 | SPEC-001 | `docs/specs/001-project-foundation/spec.md` (content) | Approved v1.1.0 (hosting amendment confirmed 2026-11-27, PR #19); v1.2.0 approved 2026-11-27 (health routes, PR #35) | Keep approved scope; audit checklist separately |
| DOC-06 | Technical Plan | `docs/specs/001-project-foundation/plan.md` (content) | **Approved v1.0.0** (2026-11-29, issue #9) | Generate `tasks.md` from it (issue #10); no implementation before Gate C |
| DOC-07 | Requirements checklist | Existing file; all nine items attested with evidence (2026-11-29, issue #7) | Audit complete; no exceptions | Keep evidence current if SPEC-001 changes |
| DOC-08 | SDD Document Register | Existing file; this review synchronized | Active | Track open gaps and future evidence |
| DOC-09 | Root README | Existing file; references aligned 2026-11-26 | Active — references aligned | None (GAP-01/GAP-02 closed by issue #1) |
| DOC-10 | `docs/README.md` | Rewritten 2026-11-26 as a link index | Navigation page (no status) | None; status lives only in this register |
| DOC-11 | UI/UX references | `docs/design/ui-ux-reference.md` and `docs/design/mockups/` (content) | Reference record v1.0.0 (2026-11-29); mockup approved 2026-11-10 | None for the reference; the ADR policy half of GAP-10 is tracked separately (DOC-12) |
| DOC-12 | ADR | `docs/adr/README.md` (content; ADR policy and index) | Policy approved v1.0.0 (2026-11-29); ADRs conditional | Write an ADR only for triggers ADR-T1 … ADR-T3; keep the index in Section 9 of the policy current |
| DOC-13 | Tasks | `docs/specs/001-project-foundation/tasks.md` (content) | **Approved v1.0.0** (2026-11-29, issue #10) | Status lives in the slice issues; follow the change rules of tasks §1 |
| DOC-14 | ADR-001 Azure deployment target | `docs/adr/ADR-001-azure-deployment-target.md` (content) | Accepted 2026-11-27 | Maintainer to fill in rationale |
| DOC-15 | SPEC-002 Azure Deployment | `docs/specs/002-azure-deployment/spec.md` (content) | Draft v0.1.1 | Resolve OQ-201 … OQ-208 (OQ-209 resolved); approve before any Azure spend |

### Remaining Gaps — GAP-01 … GAP-10 and GAP-12 closed; all others OPEN

Each gap is tracked as a GitHub issue; see tracking issue
[#17](https://github.com/developzoneio/family-memories/issues/17) for the gap-to-issue mapping.

| Gap | Priority | Open issue | Completion evidence required later |
|---|---|---|---|
| GAP-01 | P0 | **Closed — 2026-11-26.** Incorrect links to legacy `specs/` path in existing documents | Root README, `docs/README.md`, checklist and plan section 4 now use the `docs/specs/` mapping ([#1](https://github.com/developzoneio/family-memories/issues/1)) |
| GAP-02 | P0 | **Closed — 2026-11-26.** README/starter documentation and historical metadata are inconsistent | Root README status synced with this register; `docs/README.md` holds no status; SPEC-001 branch name and approval checkbox corrected without a version change ([#1](https://github.com/developzoneio/family-memories/issues/1)) |
| GAP-03 | P0 | **Closed — 2026-11-27.** Backend Design has no substantive canonical content | Backend Design v1.0.0 approved by the maintainer; the unrecoverable earlier sessions were replaced by decisions taken in session ([#3](https://github.com/developzoneio/family-memories/issues/3), PR #35) |
| GAP-04 | P0 | **Closed — 2026-11-29.** Frontend Design and approved mockup references not fully exported/verified | Frontend Design v1.0.0 approved by the maintainer; the unrecoverable earlier session was replaced by the maintainer-supplied mockup and technology proposal plus decisions taken in session, and the approved mockup images were committed with a provenance record ([#4](https://github.com/developzoneio/family-memories/issues/4), PR #36; DES-005, [#8](https://github.com/developzoneio/family-memories/issues/8)) |
| GAP-05 | P0 | **Closed — 2026-11-29.** TDD Milestone 1 scope (OQ-001) not verified against SPEC-001 | Explicit boundary agreement in Technical Design Section 6, approved v1.0.0 by the maintainer: the original TDD is not recovered and is replaced; Milestone 1 is exactly SPEC-001 §8, with no discrepancy and no additional specification ([#5](https://github.com/developzoneio/family-memories/issues/5)) |
| GAP-06 | P1 | **Closed — 2026-11-27.** Backend stack choices (OQ-002) not verified | .NET 10, PostgreSQL 18 and EF Core 10 migrations decided by the maintainer and recorded in Backend Design STK-01 … STK-06 ([#3](https://github.com/developzoneio/family-memories/issues/3), PR #35) |
| GAP-07 | P1 | **Closed — 2026-11-29.** Development OS, local infrastructure and CI choices (OQ-003–OQ-005) pending | Maintainer decisions recorded in `plan.md` section 2: Windows 11 with WSL2 and Ubuntu 24.04 LTS (OQ-003); PostgreSQL 18 in Docker Compose with native toolchains (OQ-004); GitHub Actions (OQ-005) ([#6](https://github.com/developzoneio/family-memories/issues/6)) |
| GAP-08 | P1 | **Closed — 2026-11-27.** Product Requirements baseline is an empty placeholder | Baseline exported with every statement labeled and sourced, reviewed and approved as v1.0.0 by the maintainer ([#2](https://github.com/developzoneio/family-memories/issues/2), PR #34) |
| GAP-09 | P1 | **Closed — 2026-11-29.** SPEC-001 checklist audit is incomplete | All nine criteria in `checklists/requirements.md` ticked with section and ID evidence, no exceptions; maintainer re-confirmed the scope of SPEC-001 v1.2.0; spec §11 OQ-001 and OQ-002 synchronized as resolved ([#7](https://github.com/developzoneio/family-memories/issues/7)) |
| GAP-10 | P2 | **Closed — 2026-11-29.** UI/UX reference provenance and ADR location/use are unresolved | Mockup images identified by the maintainer and committed with a provenance record (DES-005); conditional ADR policy written in `docs/adr/README.md` (ADR-000): single location, triggers ADR-T1 … ADR-T3, naming, lifecycle, editing rules, template and index ([#8](https://github.com/developzoneio/family-memories/issues/8)) |
| GAP-11 | Deferred | Tasks, implementation and acceptance verification are not started | Authorized later SDD gates; no work in this review |
| GAP-12 | P0 | Health route conflict (SPEC-002 OQ-209): SPEC-001 fixes `/health/live` and `/health/ready`, but Static Web Apps forwards only `/api/*` to a linked App Service. **Closed — 2026-11-27.** | Decided `/api/health/live` and `/api/health/ready`; SPEC-001 amended to v1.2.0 and approved; SPEC-002 OQ-209 resolved ([#3](https://github.com/developzoneio/family-memories/issues/3), PR #35) |
| GAP-13 | P1 | SPEC-002 is a draft: Azure region, SKUs/budget, domain, code-deployment method, DB network access, migrations in Azure and monitoring are open (OQ-201 … OQ-208); Portal runbook not written; ADR-001 rationale not recorded | SPEC-002 approved, plan and runbook written, ADR-001 rationale filled in |

**Reconciliation finding:** The confirmed issues concern documentation locations, review/status records, and missing primary design sources. A substantive conflict between SPEC-001 functional requirements and an earlier full Technical Design cannot be asserted without the original design source. The technology suggestions in draft `plan.md` remain proposals, not approved decisions.

**Source limitations:** GitHub file existence and content were checked directly. Prior chat decisions were available through Project conversation context and a Project SDD snapshot; complete earlier Backend/Frontend/Technical Design transcripts were not independently validated during this review. Consequently, source-dependent technical details remain Unverified.

**Remediation boundary:** This synchronization records the approval and current evidence; it does not close GAP-01 through GAP-11, revise architecture, edit technical plan, fill empty placeholders, create files, or advance the workflow. (Later updates: GAP-01/GAP-02 were closed on 2026-11-26 by issue #1, and GAP-08 on 2026-11-27 by issue #2; see Section 8.)

## 8. Change history

| Date | Version | Change | Decision / source |
|---|---|---|---|
| 2026-11-11 | 1.0.0 | Initial register generated; inventoried SPEC-001, plan, checklist, README; synchronized administrative approval metadata and flagged chat-only Backend/Frontend/TDD and pending deliverables. | User request to introduce an SDD-generated-document checklist; SPEC-001 approval stated in chat. |
| 2026-11-11 | 1.1.0 | Synchronized DR-001/DR-002 and Step 2 Final Review; verified remote file inventory, canonical mapping, matrix and open gaps. | Explicit project maintainer approvals in chat; GitHub remote branch inspection. |
| 2026-11-26 | 1.2.0 | Closed GAP-01/GAP-02: fixed legacy `specs/` paths (root README, `docs/README.md`, checklist, plan section 4 tree); rewrote `docs/README.md` as a navigation page (GOV-003); synced root README status; administrative SPEC-001 fixes (branch name, approval checkbox) with version kept at 1.0.0; linked tracking issue #17. | GitHub issue #1; maintainer decisions in session (navigation page, no spec version bump, fix plan tree in #1). |
| 2026-11-27 | 1.3.0 | Added ADR-001 (Azure replaces home self-hosting; accepted) and SPEC-002 Azure Deployment (draft v0.1.0). Amended SPEC-001 to v1.1.0 (§2, FR-014, §8, AT-011; pending confirmation through PR merge); updated draft plan (hosting context row, AT-011, R-005); added DR-003, GAP-12, GAP-13 and a Gate B item; superseded "home self-hosting" in confirmed context. | Maintainer decisions in session 2026-11-27: Azure replaces home; new SPEC-002; App Service + Static Web Apps + PostgreSQL Flexible Server + Key Vault; manual Portal provisioning. |
| 2026-11-27 | 1.3.1 | Recorded SPEC-001 v1.1.0 as approved: the maintainer merged PR #19, which is the confirmation step stated in 1.3.0. Updated the SPEC-001 header, SDD-001, DOC-05 and the root README; the scope-approval DoD box now applies to v1.1.0. No requirement change. Restored chronological order of history rows. | PR #19 merged 2026-11-27 by the maintainer; maintainer decision in session 2026-11-27. |
| 2026-11-27 | 1.4.0 | Added the Product Requirements baseline (DES-001, issue #2), approved by the maintainer as v1.0.0: every statement labeled Confirmed, Proposal or Open with its source; open questions OQ-P01 … OQ-P17, with maintainer decisions on OQ-P02 … OQ-P06, OQ-P09 … OQ-P14 and OQ-P17. Added the product-evidence export as DES-006. Updated DES-001 and DOC-01, closed GAP-08, updated status counts, the root README and `docs/README.md`. Corrected the SPEC-001 version in the status counts (v1.0.0 to v1.1.0) and the stale SPEC-001 line in the root README. | Maintainer request and decisions in session 2026-11-27; ChatGPT product-evidence export dated 2026-11-27 supplied by the maintainer (partial coverage), committed at the maintainer's request; approval of v1.0.0 stated in session and confirmed by merging PR #34. |
| 2026-11-29 | 1.15.0 | **Gate C complete** (issue #10): wrote and approved `tasks.md` v1.0.0, 38 tasks in five slices and the acceptance issue, with traceability and change rules. Updated SDD-004, DOC-13, the three Gate C items (checked), the implementation gate (now D), the dependency diagram, the sequence, the status counts (no placeholder left), the confirmed-context note, the root README and `docs/README.md`. | Maintainer decisions in session 2026-11-29: one issue and one pull request per slice (option a), task template and size rule, test first (option a), change rules (part 1) and status in issues (option a); tasks approved ("duyệt"). |
| 2026-11-29 | 1.14.0 | **Gate B complete** (issue #9): `plan.md` approved as v1.0.0. The maintainer ratified the Milestone 1 proposals in seven groups (backend structure; backend tests; data and configuration; logging, errors and code style; frontend shell; version policy; ports, repository and system rules). Recorded as Confirmed in Backend Design v1.1.0, Frontend Design v1.1.0 and Technical Design v1.2.0 with source `PLAN-001 (#9)`; proposals not needed by Milestone 1 stay Proposal and are listed in plan section 11. Updated SDD-003, DES-002, DES-003, DES-004, DOC-06, both remaining Gate B items (checked), the implementation gate (now C), the dependency diagram, the sequence, the status counts, the confirmed-context note, the root README and `docs/README.md`. | Maintainer decisions in session 2026-11-29: approach (a), groups 1 … 7 approved as recommended ("duyệt nhóm N theo khuyến nghị"), plan approved ("duyệt"). |
| 2026-11-29 | 1.13.0 | Wrote and approved the ADR policy `docs/adr/README.md` (ADR-000 v1.0.0, issue #8): single location `docs/adr/` with a rule for tools that default elsewhere; triggers ADR-T1 … ADR-T3; decision placement between ADRs, owning documents and register DR rows; naming and numbering; status lifecycle; Accepted ADRs immutable except listed edits; process, template and index. Closed GAP-10; updated ADR-000, DOC-12, the Section 7 decision-record note, the status counts, the confirmed-context note, the root README and `docs/README.md`. Corrected two stale lines: the Remaining Gaps heading did not list GAP-09 (closed in 1.12.0), and the status counts said no substantive ADR exists. | Maintainer decisions in session 2026-11-29: tasks 1 … 3 of issue #8 accepted as done by PR #36; triggers option B; DR role option a; lifecycle and immutability option a; tool rule option a; policy approved ("duyệt"). |
| 2026-11-29 | 1.12.0 | Completed the SPEC-001 review checklist audit (SDD-002, issue #7): all nine criteria ticked with section and ID evidence, no exceptions; checklist header and an audit entry in its approval record added. Synchronized SPEC-001 §11 OQ-001 and OQ-002 as resolved, with a revision row and no version change. Closed GAP-09; updated SDD-001, SDD-002, DOC-07, the status counts, the confirmed-context note and the root README. `plan.md` and its approval gate are unchanged (issue #9). | Maintainer decisions in session 2026-11-29: criterion 3 judged as traceability (option a), criterion 7 ticked with plan ratification left to issue #9, OQ-001/OQ-002 synchronized in this issue (option a), scope of v1.2.0 re-confirmed ("Có, tôi xác nhận duyệt scope v1.2.0"). |
| 2026-11-29 | 1.11.0 | Recorded the maintainer decisions of issue #6 (GAP-07): OQ-003 Windows 11 with WSL2 and Ubuntu 24.04 LTS, with the repository in the WSL file system; OQ-004 PostgreSQL 18 in Docker Compose with a named volume and native .NET and Node toolchains (Docker Desktop with WSL integration proposed); OQ-005 GitHub Actions on Ubuntu runners. `plan.md` section 2 rows marked Decided, sections 4, 7 and 11 and the approval gate updated (`verify.ps1` dropped, `.gitattributes` proposed); SPEC-001 §11 marked resolved without a version change; Technical Design synchronized to v1.1.0 (no new decision). Closed GAP-07; checked the Gate B open-question item; updated SDD-001, SDD-003, DES-004, DOC-06, the confirmed-context note, the sequence, the snapshot and the root README. The plan itself is still a draft (issue #9). | Maintainer decisions in session 2026-11-29 ("duyệt phương án B", "chọn phương án A" for local infrastructure, "chọn phương án A" for CI); tools inspected on the maintainer's machine (Windows 11 with .NET 10 and Node 24, WSL2 Ubuntu 24.04 without them, Docker Desktop installed). |
| 2026-11-29 | 1.10.0 | The maintainer approved the Technical Design as v1.0.0 (DES-004, issue #5); no content change from the reviewed draft v0.1.0. SPEC-001 OQ-001 resolved; closed GAP-05. Updated DES-004, DOC-04, GAP-05, both Gate B Technical Design items (checked), status counts, the dependency diagram, the recommended sequence, the implementation-gate note and the plan and README status lines. Open questions OQ-T01 … OQ-T04 move to the places named in the Technical Design Section 10. | Approval stated by the maintainer in session on 2026-11-29 ("duyệt"). |
| 2026-11-29 | 1.9.0 | Added the Technical Design (DES-004, issue #5) as **draft v0.1.0**, written from scratch because the original ChatGPT Technical Design Document of 2026-10-30 was not supplied or recovered. It is a system-level overview linking to the owning documents (system context, decision ownership, milestone map, environments, cross-cutting rules) and records in Section 6 the Milestone 1 boundary agreement for SPEC-001 OQ-001 (GAP-05): Milestone 1 is exactly SPEC-001 §8, with no authentication or family management, no discrepancy and no additional specification. New open question OQ-T01 (importing existing family photos, which SPEC-001 §8 and SPEC-002 §6 exclude but no milestone takes up), partly resolved: the import is required (BND-06) and gets its own milestone after M7 (MIL-10); sources, volume and dates still open. Updated DES-004, DOC-04, GAP-05, both Gate B Technical Design items, status counts (17 nonempty files, 2 placeholders), the dependency diagram, the recommended sequence, the implementation-gate note, the plan OQ-001 row and references, and the root README. GAP-05 stays open until approval. | Maintainer decisions in session 2026-11-29 ("xây dựng tài liệu từ đầu giúp tôi", "tôi chọn phương án A", "đồng ý, viết bản nháp đi", "OQ-T01: yes", "tôi chọn phương án C"). |
| 2026-11-29 | 1.8.0 | The maintainer approved the Frontend Design as v1.0.0 (DES-003, issue #4); no content change from the reviewed draft v0.5.0. Closed GAP-04. Updated DES-003, DOC-03, GAP-04, the Gate B frontend-design item, status counts, the recommended sequence, the implementation-gate note and the plan and README status lines. Open questions OQ-F05 … OQ-F08, OQ-F10 and OQ-F12 … OQ-F15 move to the specifications named in the Frontend Design Section 15. | Approval stated by the maintainer in session on 2026-11-29 ("duyệt tài liệu"); the document is carried by PR #36. |
| 2026-11-29 | 1.7.0 | Added the UI/UX mockup reference (DES-005, issue #8, first half of GAP-10): the two approved mockup images (web and mobile-browser views) in `docs/design/mockups/` and the record `docs/design/ui-ux-reference.md` with provenance, content review and usage rules, committed with the maintainer's permission. Frontend Design revised to v0.5.0: colors, radius and spacing decided from pixels sampled from the mockup with contrast ratios (Section 8, deep violet `#5e27ce` for buttons and links because the mockup's own button misses WCAG AA); Home is the feed and Timeline a separate page; the label for "Family" is "Thành viên"; the Tablet class uses the mobile pattern with a 768 px check; the Section 11 differences are decided in the milestone specifications; OpenAPI questions deferred. Updated DES-003, DES-005, DOC-03, DOC-11, GAP-04, GAP-10, counts (19 tracked files) and the sequence. The Frontend Design is still a draft; no approval recorded. | Maintainer decisions in session 2026-11-29 ("có", "dựa vào mockup bạn quyết định cho tôi", "bạn chọn giúp tôi", "để quyết định sau", "đồng ý"); pixel samples of the web mockup image. |
| 2026-11-29 | 1.6.4 | Frontend Design (DES-003) revised to v0.4.0: added Section 14, Project structure, as Confirmed by the maintainer. `src/frontend/` is kept; one responsive `AppShell` replaces separate desktop and mobile layouts; the mockup's size classes become Tailwind breakpoint tokens; feature folders are created per milestone with no empty scaffolding; there is no `stores/` or top-level `hooks/`; tests are colocated with `e2e/` for Playwright; `src/api/http-client.ts` is the single HTTP module (INT-03 and FTC-16 become Confirmed). Open questions renumbered (Open questions are now Section 15); OQ-F12 narrowed and OQ-F15 added. Aligned the draft plan §4 tree (frontend tests live in `src/frontend`). No approval of the Frontend Design recorded. | Maintainer decisions in session 2026-11-29 (keep `src/frontend`; record the structure as Confirmed); review of the maintainer's folder sketch against PLAN-001 §4 and the Backend Design. |
| 2026-11-29 | 1.6.3 | Frontend Design (DES-003) revised to v0.3.1: the maintainer confirmed that the two mockup images supplied in session are the mockup approved on 2026-11-10, which settles the provenance of the mockup-sourced rows. OQ-F01 narrows to whether the images may be committed to the public repository (issue #8, GAP-10). Updated DES-005, DOC-11, DOC-03 and the recommended sequence. The images are still not committed; no approval of the Frontend Design recorded. | Maintainer statement in session 2026-11-29 ("đúng ảnh mockup là bản tôi duyệt"). |
| 2026-11-29 | 1.6.2 | Frontend Design (DES-003) revised to v0.3.0: the maintainer accepted a revised library list. Differences from the recovered proposal: TypeScript ~6.0.3 instead of 7 (typescript-eslint supports only `<6.1.0`), React Router 8 instead of 7, yet-another-react-lightbox instead of PhotoSwipe (no release since 2024-05-24), no Zustand in the baseline. Added i18next with react-i18next, self-hosted Fontsource fonts, Node 24, and both ESLint and Prettier. OQ-F02 and OQ-F03 resolved; OQ-F14 (OpenAPI for Orval) stays Open. Updated DES-003, DOC-03, GAP-04, counts, SDD-003 note and the draft plan (stack rows, CI format check). The Frontend Design is still a draft; no approval recorded. | Maintainer decisions in session 2026-11-29 ("đồng ý", "dùng cả 2"); npm registry metadata, React Router upgrade guide and ASP.NET Core OpenAPI documentation checked 2026-11-29. |
| 2026-11-29 | 1.6.1 | Frontend Design (DES-003) revised to v0.2.0: added the assistant's original technology and library proposal from the earlier Frontend Design session, supplied by the maintainer (quoted in its Appendix A), with versions checked against npm. Styling is now proposed as Tailwind CSS 4 with shadcn/ui (still not accepted); React Router 7 vs 8, the translation library and OpenAPI / Orval are Open; library adoption staged by milestone. Open questions now OQ-F01 … OQ-F14. Updated DES-003, DOC-03, GAP-04, counts and the draft plan rows. No approval recorded. | Technology proposal text supplied by the maintainer in session 2026-11-29; npm registry check 2026-11-29. |
| 2026-11-29 | 1.6.0 | Added the Frontend Design (DES-003, issue #4) as **draft v0.1.0, not approved**: React Confirmed; TypeScript, Vite, Vitest / React Testing Library and Playwright Proposals; styling / UI system Open; mockup screens, size classes (Mobile ≤ 576, Tablet 577–992, Desktop ≥ 993 px), Milestone 1 shell constraints and mockup-versus-requirements conflicts recorded; open questions OQ-F01 … OQ-F13. Updated DES-003, DOC-03, the Gate B frontend-design item, status counts, the dependency diagram and sequence, and GAP-04 (kept open until approval). Aligned the draft plan's frontend rows and OQ-002. | GitHub issue #4; mockup images (web and mobile-browser views) supplied by the maintainer in session 2026-11-29; the earlier ChatGPT Frontend Design session was not recovered. |
| 2026-11-27 | 1.5.0 | Added the Backend Design (DES-002, issue #3), approved by the maintainer as v1.0.0: .NET 10 LTS, PostgreSQL 18, EF Core 10 with explicit migrations, Clean Architecture, ASP.NET Core Identity direction, `/api` routes, maintainer coding standards as project rules; open questions OQ-B01 … OQ-B08 (OQ-B09 resolved). Amended SPEC-001 to v1.2.0 (health routes under `/api`; approved), SPEC-002 to v0.1.1 (OQ-209 resolved), aligned the draft plan, and corrected Product Requirements QLT-07 (v1.0.1, approved). Updated SDD-001, SDD-003, SDD-101, DES-001, DES-002, DOC-02, DOC-05 and DOC-15; closed GAP-03, GAP-06 and GAP-12; ticked the Gate B backend-design and health-route items; updated counts and the root README. | Maintainer decisions in session 2026-11-27 (decide afresh instead of recovering the earlier sessions; .NET 10; PostgreSQL 18 with SQL Server only as a fallback; Clean Architecture; ASP.NET Core Identity; `/api/health/*`; adopt the coding standards, with static classes allowed only for extension methods); official lifecycle pages checked 2026-11-27; approval stated in session and confirmed by merging PR #35. |
