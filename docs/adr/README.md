# Family Memories — Architecture Decision Records (ADR) Policy

> **Document ID:** ADR-000  
> **Version:** 1.0.0  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-11-29 (stated in session)  
> **Created:** 2026-11-29  
> **Owner:** Project maintainer  
> **Tracking:** GitHub issue [#8](https://github.com/developzoneio/family-memories/issues/8) (GAP-10, DOC-12)

## 1. Purpose and location

An Architecture Decision Record (ADR) is a short document that records **one** architecture or technical decision:
its context, the decision, the options considered and its consequences. It keeps the *why* of a decision available
long after the conversation that produced it.

ADRs are **conditional**. Write one only for a decision that needs durable rationale (Section 2). Most decisions
belong in the document that owns the topic.

- **Single location:** every ADR lives in `docs/adr/`. There is no second ADR folder.
- **Tools and agents:** if a tool or agent writes ADRs elsewhere by default (for example `.specs/_adr/`), move the
  file to `docs/adr/` and renumber it under Section 4 before committing. Never commit a second ADR location.

## 2. When an ADR is required

An ADR is **required** when a decision meets **at least one** of these triggers:

| ID | Trigger | Example |
|---|---|---|
| ADR-T1 | It **supersedes or reverses** a decision in an approved document (SPEC-001 §10; Technical Design OWN-02). | Replacing PostgreSQL (Backend Design STK-03) with another engine. |
| ADR-T2 | It **affects several owning documents**, or **no document owns** the topic. | ADR-001: the Azure target changed SPEC-001, the plan, the Backend Design and the Technical Design. |
| ADR-T3 | It is **costly to reverse** and **several options were weighed**. | Hosting, database engine, authentication provider, photo storage (Backend Design OQ-B04). |

An ADR is **not required** for:

- A choice that stays inside one owning document's scope. Record it there as a labeled, sourced row (for example
  Backend Design STK-01, Frontend Design FTC-02).
- A version upgrade or a library choice within an approved stack.
- A decision about the SDD process or documentation governance. Record it as a DR row in the
  [SDD Document Register](../SDD-DOCUMENT-REGISTER.md) Section 7.

If it is unclear whether a trigger applies, ask the maintainer instead of writing a speculative ADR.

## 3. Where a decision is recorded

| Kind of decision | Recorded in | Example |
|---|---|---|
| Architecture or technical decision meeting ADR-T1, ADR-T2 or ADR-T3 | An ADR in `docs/adr/` | ADR-001 |
| Choice within one topic (stack, structure, conventions, visual language) | The owning document (Technical Design Section 4) | Backend Design STK-01 … STK-08 |
| SDD process or documentation governance | A DR row in the register, Section 7 | DR-001, DR-002 |
| Architecture decision first noted in the register | A DR row that **only points to** the ADR | DR-003 → ADR-001 |

An ADR can be the owning document for its topic (Technical Design OWN-01f: ADR-001 owns hosting). When an ADR changes
another owning document, that document is updated in the same change and links back to the ADR.

## 4. Naming and numbering

- File name: `ADR-NNN-short-kebab-title.md`, for example `ADR-001-azure-deployment-target.md`.
- `NNN` is a three-digit sequence starting at `001`. Take the next unused number.
- Numbers are **never reused**, including the numbers of Rejected, Deprecated and Superseded ADRs.
- `ADR-000` is reserved for this policy.
- The title in the file's first heading matches the file name: `# ADR-NNN — Title`.

## 5. Status lifecycle

```text
Proposed ──(maintainer approves)──> Accepted ──> Superseded by ADR-NNN   (a later ADR replaces it)
    │                                  └───────> Deprecated               (no longer applies, no replacement)
    └──(maintainer rejects)──> Rejected                                   (kept as a record of what was considered)
```

| Status | Meaning |
|---|---|
| Proposed | Drafted; not yet a decision. Nothing may rely on it. |
| Accepted | Approved by the maintainer, with date and source of approval. |
| Superseded by ADR-NNN | Replaced by a later ADR; the old file stays and links to its successor. |
| Deprecated | No longer applies, and no ADR replaces it. |
| Rejected | Considered and not adopted; the file stays for the record. |

Approval is a human decision (register Section 1). Generating an ADR does not accept it.

## 6. Editing an Accepted ADR

The **Decision** of an Accepted ADR is not edited. To change a decision, write a new ADR that supersedes it.

Only these edits are allowed in an Accepted ADR, each with a dated note in the ADR:

1. Updating the status and the `Superseded by` link.
2. Fixing typos or broken links.
3. Updating progress in **Follow-up**.
4. Adding missing rationale, **with maintainer approval**, without changing the decision.

## 7. Process

1. **Draft:** create the ADR from the template (Section 8) with status **Proposed**.
2. **Review:** the maintainer accepts or rejects it; record the date and the source of approval (session, pull request).
3. **Register:** in the same change, add or update the ADR row, the status counts and the change history in the
   [SDD Document Register](../SDD-DOCUMENT-REGISTER.md) (register Section 5).
4. **Affected documents:** update every document listed under **Affects** in the same change, with a link back to
   the ADR.
5. **Index:** add the ADR to Section 9 of this file.
6. **Superseding:** set the old ADR to `Superseded by ADR-NNN`, fill in `Supersedes` in the new one, and update both
   index rows.

## 8. Template

```markdown
# ADR-NNN — Title

> **Status:** Proposed | Accepted — <who>, <date> (<source>) | Superseded by ADR-NNN | Deprecated | Rejected  
> **Date:** YYYY-MM-DD  
> **Deciders:** Project maintainer  
> **Supersedes:** <ADR or document decision replaced, or "None">  
> **Affects:** <owning documents and sections that change>

## Context

Why a decision is needed now, the constraints, and which trigger (ADR-T1, ADR-T2, ADR-T3) applies.

## Decision

The decision, stated so that it can be checked.

## Consequences

What becomes easier or harder; the options considered and why they were not chosen.

## Follow-up

Work or documents that must change because of this decision.

## References

Sources: issues, pull requests, documents, external documentation.
```

## 9. Index

| ADR | Title | Status | Triggers |
|---|---|---|---|
| [ADR-001](ADR-001-azure-deployment-target.md) | Production deployment target: Microsoft Azure (replaces home self-hosting) | Superseded by ADR-003 — 2026-12-10 | ADR-T1, ADR-T2, ADR-T3 |
| [ADR-002](ADR-002-windows-native-development.md) | Supported development environment: native Windows 11 (replaces WSL2) | Accepted — 2026-12-10 | ADR-T1, ADR-T2 |
| [ADR-003](ADR-003-home-server-deployment.md) | Production deployment target: the maintainer's home server (defers Azure) | Accepted — 2026-12-10 | ADR-T1, ADR-T2, ADR-T3 |

## 10. Change history

| Date | Version | Change |
|---|---|---|
| 2026-11-29 | 1.0.0 | First policy: triggers, decision placement, naming, lifecycle, editing rules, process, template and index (issue #8). Maintainer decisions in session: triggers option B, DR role option a, Accepted ADRs immutable except listed edits (option a), tool rule with an example path (option a). Approved by the maintainer in session ("duyệt"). |
