# SPEC-001 — Specification Review Checklist

**Specification:** [spec.md](../spec.md)  
**Review status:** Audit complete — all nine criteria attested with evidence; no exceptions (issue #7)  
**Review date:** 2026-11-29 (audit of SPEC-001 v1.2.0); scope first approved 2026-11-11 (stated in chat)

## Quality gate: before technical plan

Each criterion is ticked only with evidence. References use section numbers and stable IDs, not line numbers.

- [x] All product outcomes are expressed without prescribing incidental implementation choices.
  - Evidence: spec §1 assigns architecture, dependency versions, directory design, database technology and deployment
    topology to `plan.md` and ADRs; §2 states that the .NET version, database engine, hosting, CI provider and source
    layout are not approved by the specification; §10 leaves CI and local runtime details to the technical plan. The
    `/api/health/*` routes are a deliberate observable contract (§7), changed in v1.2.0 for the Azure proxy rule (§14).
- [x] User stories have explicit priorities and independently testable acceptance scenarios.
  - Evidence: spec §4: US-001, US-002 and US-003 are P1; US-004 and US-005 are P2. Every acceptance scenario is
    written as Given / When / Then with a single observable result.
- [x] Every mandatory requirement has a stable ID and maps to verification evidence.
  - Evidence: spec §5 FR-001 … FR-014 and §6 NFR-001 … NFR-006 each appear in at least one row of the §9 verification
    matrix (AT-001 … AT-011); `plan.md` §8 repeats the mapping with planned automation.
  - Note: the maintainer set the bar as traceability (every ID mapped), not depth of test coverage (2026-11-29,
    issue #7). Depth is checked in `tasks.md` and acceptance; for example, AT-001 covers only part of FR-001
    (shutdown and troubleshooting documentation).
- [x] Security defaults prevent secret leakage and accidental public exposure.
  - Evidence: spec FR-005 (health responses), FR-006 (safe examples, untracked secrets and family data), FR-011
    (diagnostics without secrets), NFR-001 (privacy first), NFR-002 (local-only by default) and the §6 rule that no
    unauthenticated write API may be exposed; loopback binding is set in `plan.md` §3 and
    [Technical Design](../../../architecture/technical-design.md) ENV-01.
- [x] The responsive browser experience is specified; no native-app work is implied.
  - Evidence: spec §2 ("not a native mobile app"), US-004, FR-009 and NFR-003 (360 px and 1280 px, no horizontal
    overflow); [Frontend Design](../../../architecture/frontend-design.md) FTC-13 does not adopt a native or hybrid app.
- [x] Original + optimized photo support remains part of the wider product, not this bootstrap increment.
  - Evidence: spec §2 (eventual product keeps original and optimized renditions) and §8 (media upload, optimization
    and download excluded); [Product Requirements](../../../product/requirements.md) CAP-02 and CAP-06, with
    MS-05 placing upload and renditions in M4 and original download in M7.
- [x] Existing Backend Design / Frontend Design decisions are reconciled before tool/version choices are made.
  - Evidence: every Decided technology row in `plan.md` §2 cites its source:
    [Backend Design](../../../architecture/backend-design.md) STK-01 … STK-08 (.NET 10, ASP.NET Core,
    PostgreSQL 18, EF Core 10 with Npgsql, migrations by explicit command, tests, local database) and
    [Frontend Design](../../../architecture/frontend-design.md) FTC-01 … FTC-12 and FTC-24 (React 19,
    TypeScript ~6.0, Vite 8, React Router 8, Tailwind CSS 4 with shadcn/ui, test and lint tools, Node 24, fonts);
    versions were checked against those tables during the audit. Issues #3 and #4 are closed.
  - Note: ratifying the plan as a whole stays with issue #9 (`plan.md` approval gate); this criterion attests only
    that reconciliation happened before the choices become final (maintainer decision, 2026-11-29, issue #7).
- [x] OQ-001 to OQ-005 are resolved or recorded as assumptions for the technical plan.
  - Evidence: all five are resolved in spec §11 and `plan.md` §11: OQ-001 by
    [Technical Design](../../../architecture/technical-design.md) Section 6 (BND-01 … BND-05, issue #5); OQ-002 by
    Backend Design STK-01 … STK-06 and Frontend Design FTC-05 (issues #3, #4); OQ-003 … OQ-005 by maintainer
    decisions in `plan.md` §2 (issue #6). The register Gate B item for OQ-001 … OQ-005 is checked.
- [x] Maintainer has reviewed and approved scope.
  - Evidence: the maintainer re-confirmed the scope of SPEC-001 v1.2.0 (§8 Boundary and non-goals) during this
    audit on 2026-11-29 (issue #7). Earlier approvals: v1.0.0 in chat (2026-11-11), v1.1.0 by merging PR #19 and
    v1.2.0 by merging PR #35 (spec header and §14).

## Approval record

- Reviewer: Project maintainer (chat approval)
- Decision: SPEC-001 approved; individual checklist attestations not assumed
- Date: 2026-11-11
- Notes / requested amendments: File status synced only; design-document reconciliation remains outstanding for plan approval.

### Checklist audit (issue #7)

- Reviewer: Project maintainer (decisions stated in session)
- Decision: all nine criteria attested with the evidence above; no exceptions recorded. Scope of SPEC-001 v1.2.0
  re-confirmed.
- Date: 2026-11-29
- Notes: spec §11 OQ-001 and OQ-002 marked resolved as an administrative synchronization (no requirement or
  version change). Plan approval remains open in issue #9.

**Next artifact after approval:** `docs/specs/001-project-foundation/plan.md`, followed by `tasks.md`.
