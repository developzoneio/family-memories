# SPEC-002 — Specification Review Checklist

**Specification:** [spec.md](../spec.md)  
**Review status:** Complete — all nine criteria met (issue #24)  
**Review date:** 2026-12-10 (audit of SPEC-002 v0.2.0, approved as v1.0.0)

## Quality gate: before technical plan

Each criterion is ticked only with evidence. References use section numbers and stable IDs, not line numbers.

- [x] Outcomes are observable and do not prescribe incidental implementation choices.
  - Evidence: spec §1 leaves resource names and settings to `plan.md` and the runbook; §4 states outcomes. The Azure
    services come from ADR-001, and the region, tiers, domain and deployment method are maintainer decisions (§8).
- [x] User stories have explicit priorities and independently testable acceptance scenarios.
  - Evidence: spec §3: US-201 to US-204 are P1 and US-205 is P2; every scenario is Given / When / Then.
- [x] Every requirement has a stable ID and maps to verification evidence.
  - Evidence: FR-201 to FR-212 and NFR-201 to NFR-206 each appear in at least one §7 row. Before v0.2.0, NFR-201,
    NFR-203, NFR-204 and NFR-206 had no test; AT-202, AT-203 and AT-208 now cover them.
- [x] Security defaults prevent secret leakage and unintended exposure.
  - Evidence: FR-206 (HTTPS), FR-208 (Key Vault with a managed identity), FR-209 (database access), NFR-202 (no secrets
    in Git, logs or screenshots), NFR-203 (least privilege), OQ-204 (OpenID Connect, no publish profile).
- [x] No real family data reaches Azure before authentication.
  - Evidence: NFR-201, §9, and the AT-202 check. The site itself is public: until then it serves only the shell with
    placeholders and the health endpoints.
- [x] The boundary excludes work that belongs to other specifications.
  - Evidence: §6 excludes authentication, photo upload, Blob Storage, infrastructure as code and staging. The custom
    domain moved into scope by OQ-203.
- [x] Cost is bounded.
  - Evidence: OQ-202 and §8.1 (estimate 45.54 USD, budget 60 USD per month), FR-212, AT-212.
- [x] Open questions are resolved or assigned to the plan.
  - Evidence: OQ-201 to OQ-204 and OQ-209 are resolved; OQ-205 to OQ-208 belong to the plan (issue #25).
- [x] Maintainer has reviewed and approved the scope.
  - Evidence: approval stated in session on 2026-12-10.

## Approval record

- Reviewer: Project maintainer
- Decision: SPEC-002 approved as v1.0.0; the real domain name stays out of the public repository
- Date: 2026-12-10

**Next artifact after approval:** `docs/specs/002-azure-deployment/plan.md` (issue #25).
