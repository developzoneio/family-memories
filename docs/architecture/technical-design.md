# Family Memories — Technical Design

> **Document ID:** DES-004  
> **Version:** 1.10.0  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-11-29 (approval stated in session). v1.1.0 only
> synchronizes Sections 4, 6, 7 and 10 with the maintainer decisions of issue #6; no new decision. v1.2.0
> confirms the Milestone 1 proposals ratified with the SPEC-001 plan (issue #9). v1.3.0 synchronizes
> Sections 7 and 10 with ADR-002 (native Windows development)  
> **Created:** 2026-11-29  
> **Owner:** Project maintainer  
> **Tracking:** GitHub issue [#5](https://github.com/developzoneio/family-memories/issues/5) (DES-004, DOC-04, GAP-05;
> SPEC-001 OQ-001)

> **Hosting changed, 2026-12-10:** production runs on the maintainer's home server
> ([ADR-003](../adr/ADR-003-home-server-deployment.md), [plan](../specs/003-home-server-deployment/plan.md)); Azure is
> deferred. Rows that still name Azure are history; media storage is decided by
> [SPEC-005](../specs/005-photo-upload/spec.md).

## 1. Purpose and how to read this document

This document is the **system-level overview** of Family Memories. It shows how the parts of the system fit together,
which document owns which decision, how the milestones follow each other, and the rules that apply across the whole
stack and every environment. Section 6 records the **Milestone 1 boundary agreement** between this design and
SPEC-001 (OQ-001, GAP-05).

It deliberately **does not repeat** the detailed designs. Stack, structure and conventions are in the
[Backend Design](backend-design.md) (DES-002) and the [Frontend Design](frontend-design.md) (DES-003); hosting is in
[ADR-001](../adr/ADR-001-azure-deployment-target.md) and [SPEC-002](../specs/002-azure-deployment/spec.md). Rows here
link to those documents instead of restating them. **This document never overrides them** (OWN-02).

Every statement carries one label, with the same meaning as in the
[Product Requirements baseline](../product/requirements.md):

| Label | Meaning |
|---|---|
| **Confirmed** | Backed by a source in Section 2: an explicit maintainer decision, or an approved or accepted repository document. |
| **Proposal** | Suggested by this document or by a draft, and not explicitly decided by the maintainer. |
| **Open** | Not decided. Tracked in Section 10, usually with the milestone or issue that must decide it. |

## 2. Sources

| Key | Source | Date | Notes |
|---|---|---|---|
| M | Maintainer decisions in the Claude Code session that drafted this document | 2026-11-29 | Asked for the document to be built from scratch instead of supplying the original ("xây dựng tài liệu từ đầu giúp tôi"); chose an overview document that links to the owning documents instead of repeating them ("tôi chọn phương án A"); agreed to the outline, including the Milestone 1 boundary conclusion of Section 6 and recording the import of existing family photos as Open ("đồng ý, viết bản nháp đi"); then decided that existing family photos must be imported ("OQ-T01: yes"), in their own milestone after M7 ("tôi chọn phương án C", chosen over joining M4 or a milestone right after M4). |
| DES-001 | [Product Requirements baseline](../product/requirements.md) | Approved v1.0.0, 2026-11-27 | Product scope, privacy model and milestone outline (MS-01 … MS-06). |
| DES-002 | [Backend Design](backend-design.md) | Approved v1.0.0, 2026-11-27 | Backend stack, structure, API, data, configuration and conventions. |
| DES-003 | [Frontend Design](frontend-design.md) | Approved v1.0.0, 2026-11-29 | Frontend stack, layout, Milestone 1 shell, testing and project structure. |
| ADR-001 | [ADR-001 Azure deployment target](../adr/ADR-001-azure-deployment-target.md) | Accepted, 2026-11-27 | Azure services and manual Portal provisioning. |
| SPEC-001 | [SPEC-001 Project Foundation](../specs/001-project-foundation/spec.md) | Approved v1.2.0, 2026-11-27 | Milestone 1 behavior and boundary (§8). |
| SPEC-002 | [SPEC-002 Azure Deployment](../specs/002-azure-deployment/spec.md) | Draft v0.1.1 | Supports **Proposal** labels only. |
| PLAN-001 | [SPEC-001 technical plan](../specs/001-project-foundation/plan.md) | Approved v1.0.0, 2026-11-29 (issue #9) | Supports **Confirmed** labels for the decisions the maintainer ratified with the plan, cited as `PLAN-001 (#9)`; other plan content supports **Proposal** labels only. |
| DES-006 | [Product-evidence export](../product/sources/family-memories-product-evidence.md) | 2026-11-27 | Provenance of the original Technical Design request (PRD-J01, PRD-K05). |

**Original Technical Design Document.** On 2026-10-30 the maintainer asked in a ChatGPT conversation for "Technical
Design Document chi tiết" and step-by-step guidance for Milestone 1 (DES-006 PRD-J01). That document was never exported
to this repository and could not be read by the evidence export (DES-006, "Referenced but unreadable"). The maintainer
did not supply it and chose to build this document from scratch (M). This document therefore **replaces** the original;
nothing from it is carried over, and its Milestone 1 boundary cannot be compared directly (Section 6).

## 3. System context

| ID | Statement | Label | Source |
|---|---|---|---|
| CTX-01 | Family Memories is a private photo-sharing web application for **one family per deployment**, used in desktop and mobile browsers; there is no native app. | Confirmed | DES-001 FAM-01, OUT-01 |
| CTX-02 | The system has three runtime parts: a **React single-page application**, one **ASP.NET Core API** (a Clean Architecture monolith) and one **PostgreSQL 18** database. | Confirmed | DES-002 STK-02, STK-03, ARC-01; DES-003 FTC-01 |
| CTX-03 | In production, the API container serves the frontend and `/api`, and Cloudflare Tunnel publishes it. Secrets are protected files on the server. | Confirmed | ADR-003; SPEC-003 plan (#60) |
| CTX-04 | Locally, the Vite dev server forwards `/api` to the API, so the browser sees the **same paths and a single origin** in both environments. | Confirmed | DES-002 API-01 |
| CTX-05 | From Milestone 4, photo files live **on the home server's disk, outside the database**. The browser sends each photo to the API in its own request, and the manual backup copies new originals to the external drive with the database. | Confirmed | DES-002 MED-01, MED-02; SPEC-005 (M, 2026-12-14) |

```text
Home server (SPEC-003)                              Local development (SPEC-001)

Browser                                             Browser
   │ HTTPS                                             │ http://localhost
   v                                                   v
Cloudflare Tunnel                                   Vite dev server ── static files, hot reload
   │                                                   │ /api (dev proxy)
   v                                                   v
API container: static files and /api                dotnet run: FamilyMemories.Api
   │            ^ protected secret files               │            ^ user secrets / untracked .env
   v                                                   v
PostgreSQL 18 container, named volume               PostgreSQL 18 container, named volume
```

## 4. Document map and decision ownership

| ID | Topic | Owning document | Label | Source |
|---|---|---|---|---|
| OWN-01a | Product scope, roles, privacy model, capabilities, milestone order | DES-001 Product Requirements | Confirmed | DES-001 §1 |
| OWN-01b | Observable behavior and acceptance tests of an increment | The milestone specification (SPEC-001, SPEC-002, later specs) | Confirmed | SPEC-001 §1, §13 |
| OWN-01c | Backend stack, structure, API, data, configuration, logging, error handling, C# conventions | DES-002 Backend Design | Confirmed | DES-002 §1 |
| OWN-01d | Frontend stack, layout, visual language, Milestone 1 shell, frontend testing and structure | DES-003 Frontend Design | Confirmed | DES-003 §1 |
| OWN-01e | Approved mockup images and their provenance | DES-005 UI/UX reference (`docs/design/`) | Confirmed | DES-005 |
| OWN-01f | Hosting | ADR-003; environment detail in SPEC-003 and its plan and runbook | Confirmed | ADR-003 |
| OWN-01g | Development OS, local infrastructure and CI provider | SPEC-001 `plan.md`, decided under issue [#6](https://github.com/developzoneio/family-memories/issues/6) | Confirmed | SPEC-001 OQ-003 … OQ-005 (resolved 2026-11-29); PLAN-001 §2 |
| OWN-01h | System context, decision ownership, milestone map, Milestone 1 boundary, cross-cutting rules | This document | Confirmed | M |
| OWN-01i | Document inventory and status of every document | [SDD Document Register](../SDD-DOCUMENT-REGISTER.md) | Confirmed | SDD-REG-001 §1 |
| OWN-02 | **Precedence.** This document links and summarizes; it never overrides the owning document. If a summary here disagrees with its owner, the owner wins and this document is corrected. A decision that changes an owner's content is made in the owner (or in an ADR that supersedes it), not here. | Confirmed | M; SPEC-001 §10, §13 |
| OWN-03 | A new cross-cutting rule that no owning document covers is recorded here, in Section 8. | Proposal | This document |

## 5. Milestone map

| ID | Milestone | Specification | Status | Design direction already recorded | Label | Source |
|---|---|---|---|---|---|---|
| MIL-01 | **M1 Project Foundation**: local development, health checks, baseline database, responsive shell, tests, CI | SPEC-001 | Approved v1.2.0; plan draft | DES-002 ARC-07, DAT-06; DES-003 §10, FTC-23 | Confirmed | DES-001 MS-01 |
| MIL-02 | **M2 Home Server Deployment**: runbook, HTTPS through Cloudflare Tunnel, secrets, alerts, backup and restore | SPEC-003 | Approved v1.0.0 | ADR-003 | Confirmed | DES-001 MS-02; SPEC-003 plan (#60) |
| MIL-03 | **M3** Family access: personal links, one Admin, Admin and Member roles | SPEC-004 | Approved v1.0.0 | DES-002 §8 (AUT-01 … AUT-06); DES-003 FTC-14, FTC-17, FTC-18, FTC-22 | Confirmed | DES-001 MS-05 |
| MIL-04 | **M4** Photo upload and renditions, including the storage design | SPEC-005 | Approved v1.0.0 | DES-002 §9 (MED-01 … MED-04); DES-003 FTC-19 | Confirmed | DES-001 MS-05 |
| MIL-05 | **M5** Photo posts and timeline, with comments and reactions | SPEC-007 | Approved v1.0.0 | DES-003 FTC-20, FTC-21, NAV-03 | Confirmed | DES-001 MS-05 |
| MIL-06 | **M6** Event albums | Not written | — | DES-003 FTC-21 | Confirmed | DES-001 MS-05 |
| MIL-07 | **M7** Original-photo download | Not written | — | — | Confirmed | DES-001 MS-05 |
| MIL-08 | Placement of notifications, search and filter, and a possible video capability | — | — | DES-002 MED-05, MED-06 | Open | DES-001 MS-06 |
| MIL-09 | Every milestone gets its **own approved specification** before implementation; real family data is used only from M4, once M3 is in place. | — | — | — | Confirmed | DES-001 MS-03, MS-04, MS-05 |
| MIL-10 | **Import of existing family photos**: its own milestone **after M7** (provisionally M8), so imported photos can go straight into the timeline and albums. The M3 … M7 order is unchanged. | Not written | — | — | Confirmed | M (BND-06, OQ-T01) |

## 6. Milestone 1 boundary agreement (OQ-001, GAP-05)

SPEC-001 OQ-001 asks whether the original Technical Design defined a Milestone 1 wider than SPEC-001, for example with
authentication or family management. The original is not available (Section 2), so the comparison is made against the
approved documents that now hold the Milestone 1 decisions, and the result is recorded as an explicit agreement.

### 6.1 Included in Milestone 1

| SPEC-001 §8 included item | Agreeing design statements | Label |
|---|---|---|
| Project bootstrap, pinned toolchains, operational setup documentation | DES-002 STK-01; DES-003 FTC-12, FTC-24; QA-06 | Confirmed |
| Local development | ENV-01, ENV-06 | Confirmed |
| API health and readiness | DES-002 API-02, API-03 | Confirmed |
| Database initialization and migrations, with no product tables | DES-002 STK-06, DAT-05, DAT-06 | Confirmed (explicit command) / Proposal (no product tables) |
| Responsive shell with honest placeholders | DES-003 §10, NAV-06, TST-01 … TST-03 | Confirmed |
| Configuration safety | DES-002 CFG-01 … CFG-03; SEC-03 | Confirmed / Proposal |
| Minimal test harness and CI verification | DES-002 STK-07; DES-003 FTC-09 … FTC-11; QA-01 … QA-05; ENV-02 | Confirmed / Proposal |

### 6.2 Excluded from Milestone 1, and where each item goes

| SPEC-001 §8 excluded item | Delivered in | Label | Source |
|---|---|---|---|
| Login, user registration | M3 | Confirmed | DES-001 MS-05 |
| Family setup and personal links | M3 | Confirmed | DES-001 MS-05, CAP-09 |
| Role enforcement | M3 | Confirmed | DES-001 MS-05, CAP-07; DES-002 AUT-03 |
| Media upload and optimization, object storage integration | M4 | Confirmed | DES-001 MS-05 |
| Timeline and posts | M5 | Confirmed | DES-001 MS-05 |
| Albums | M6 | Confirmed | DES-001 MS-05 |
| Media download | M7 | Confirmed | DES-001 MS-05 |
| Notifications | Not yet placed | Open | DES-001 MS-06 (OQ-T03) |
| External sharing | Never: a product non-goal | Confirmed | DES-001 PRV-05, OUT-07 |
| Backup automation | M2 (backup retention and a tested restore) | Proposal | SPEC-002 FR-211 |
| Domain, TLS and reverse-proxy configuration | M2 (HTTPS through Cloudflare Tunnel) | Confirmed | SPEC-003 FR-306; ADR-003 |
| Home server setup and deployment | M2 | Confirmed | ADR-003; SPEC-003 |
| Production release | First home-server deployment in M2 with no real family data; real family use from M4 | Confirmed | DES-001 MS-04, MS-05; SPEC-003 NFR-301 |
| Real family data migration (importing existing family photos) | **Own milestone after M7** (provisionally M8, MIL-10) | Confirmed (required, milestone) / Open (sources, volume, dates) | M; MIL-10; OQ-T01 |

### 6.3 Agreement

| ID | Statement | Label | Source |
|---|---|---|---|
| BND-01 | The original Technical Design Document is **not recovered** and is replaced by this document. Its Milestone 1 boundary cannot be verified and is not used. | Confirmed | M; Section 2 |
| BND-02 | **Milestone 1 is exactly the SPEC-001 §8 boundary.** It contains **no authentication and no family management**; both belong to M3. | Confirmed | M; DES-001 MS-01, MS-05; SPEC-001 §8 |
| BND-03 | **No discrepancy** exists between SPEC-001 and the approved design documents: every included item has an agreeing design statement (6.1), and every excluded item is either placed in a later milestone, a product non-goal, or an Open question that does not affect Milestone 1 (6.2). | Confirmed | M; Sections 6.1, 6.2 |
| BND-04 | **No additional specification is needed** to resolve OQ-001. SPEC-001 stays foundation-only; the follow-up specifications are the already planned M3 … M7 specifications (DES-001 MS-03). | Confirmed | M; DES-001 MS-03, MS-05 |
| BND-05 | The two items in 6.2 that are not fully decided (where notifications go; the sources, volume and dates of the photo import) do not block Milestone 1 and are decided before the milestone they affect (OQ-T01, OQ-T03). | Confirmed | M |
| BND-06 | Importing existing family photos is a **required later capability** in its own milestone after M7 (MIL-10), not a Milestone 1 item. It is a product scope decision, so the Product Requirements (DES-001, owner under OWN-01a) record it, with the milestone, in their next revision; until then this row and MIL-10 are its record. | Confirmed (required, milestone) / Proposal (where recorded) | M ("OQ-T01: yes", "tôi chọn phương án C"); OWN-02 |

## 7. Environments

| ID | Statement | Label | Source |
|---|---|---|---|
| ENV-01 | **Local** (SPEC-001): on native Windows (ENV-06), the frontend runs on the Vite dev server and the API with the native .NET SDK; PostgreSQL 18 runs in Docker Compose with a named volume. Everything binds to loopback, and no public exposure or router port forwarding is needed. | Confirmed | SPEC-001 NFR-002; SPEC-001 OQ-004 (resolved); PLAN-001 §2, §3; [ADR-002](../adr/ADR-002-windows-native-development.md) |
| ENV-02 | **CI**: every pull request runs the baseline checks on **GitHub Actions** Ubuntu runners with pinned toolchains and an ephemeral PostgreSQL 18; it never uses a developer's credentials or real data. | Confirmed | SPEC-001 FR-013; SPEC-001 OQ-005 (resolved); PLAN-001 §2, §9 |
| ENV-03 | **Home server** (SPEC-003): one environment only, with no staging, set up manually from a runbook. | Confirmed | ADR-003; SPEC-003 §6; SPEC-003 plan (#60) |
| ENV-04 | The **same build and the same configuration model** are used everywhere: values come from the .NET configuration system and environment variables, so the server's secret files replace local values without code changes. | Confirmed | DES-002 CFG-01; PLAN-001 R-005; PLAN-001 (#9) |
| ENV-05 | Local development and CI never need the server or Cloudflare. | Confirmed | SPEC-003 NFR-306; SPEC-001 FR-002 |
| ENV-06 | The supported development environment is **native Windows 11**. CI (ENV-02) and the production containers run Linux, so CI is the check for Linux behavior such as case-sensitive paths; other development environments are not verified. | Confirmed | [ADR-002](../adr/ADR-002-windows-native-development.md); PLAN-001 §2, §7 |

## 8. Cross-cutting rules

### 8.1 Security and privacy

| ID | Statement | Label | Source |
|---|---|---|---|
| SEC-01 | **No real family data** is stored in any environment until authentication and authorization (M3) are approved and implemented; real family data is used from M4. | Confirmed | DES-001 PRV-02, MS-04, MS-05; SPEC-002 NFR-201 |
| SEC-02 | **No endpoint that writes data** is exposed without authentication; Milestone 1 has no write endpoints at all. | Confirmed | SPEC-001 §6; DES-002 AUT-05 |
| SEC-03 | Secrets are never committed: local values live in .NET user secrets or an untracked `.env`, CI uses its own secret store, and the home server uses protected files. | Confirmed (local, server) / Proposal (CI) | DES-002 CFG-03; SPEC-003 FR-311, NFR-302 |
| SEC-04 | No secrets, tokens, connection strings or personal content appear in source control, test fixtures, screenshots, CI output or logs; logs identify records by ID only. | Confirmed (no secrets or personal data) / Proposal (IDs only) | DES-001 PRV-03; SPEC-001 NFR-001; DES-002 LOG-02 |
| SEC-05 | Health and error responses expose no hosts, names, versions, stack traces or internal topology. | Confirmed | SPEC-001 FR-005, FR-011; DES-002 API-03, API-05 |
| SEC-06 | The browser talks to one origin, so no CORS policy is opened (CTX-04). | Confirmed | DES-002 AUT-02; PLAN-001 (#9) |
| SEC-07 | Data stays on the home server and its external drive, in the house, with a copy in the maintainer's Google Drive, all administered by the maintainer. Neither the drive nor the copy in Google Drive is encrypted by Family Memories. Real family photos wait until that copy has been restored once as a test. Deleting a photo is permanent. Retention and deleting accounts are still open. | Confirmed (decided parts) / Open (retention) | DES-001 PRV-04, PRV-07, OQ-P15; SPEC-005 (M, 2026-12-14); SPEC-006 (M, 2026-12-17) (OQ-T04) |

### 8.2 Operations and data lifecycle

| ID | Statement | Label | Source |
|---|---|---|---|
| OPS-01 | The health contract `GET /api/health/live` and `GET /api/health/ready` has the **same semantics in every environment**; readiness never reports ready while the database is unavailable. | Confirmed | SPEC-001 FR-003, FR-004, NFR-006; SPEC-003 FR-307; DES-002 API-02 |
| OPS-02 | Schema changes are applied **only by an explicit migration command**, never at application startup, locally and in production. | Confirmed | DES-002 STK-06, DAT-05; SPEC-001 FR-007; SPEC-003 FR-304 |
| OPS-03 | Restarting a service never deletes data; resetting data is an explicit, clearly destructive command. | Confirmed | SPEC-001 FR-008; DES-002 DAT-07 |
| OPS-04 | Every deployment is traceable to one Git commit and has a documented rollback. | Confirmed | SPEC-003 FR-303, FR-305; plan §5 (#60) |
| OPS-05 | Healthchecks.io emails the maintainer when the server stops reporting readiness at the public address. | Confirmed | SPEC-003 plan (#60) OQ-306; DES-002 LOG-03 |

### 8.3 Quality and testing

| ID | Statement | Label | Source |
|---|---|---|---|
| QA-01 | Test layers: backend unit and integration tests (xUnit, `WebApplicationFactory`, Testcontainers with PostgreSQL 18); frontend component tests (Vitest, Testing Library); browser tests (Playwright). | Confirmed | DES-002 STK-07; DES-003 FTC-09, FTC-10; PLAN-001 (#9) |
| QA-02 | Every acceptance test of a specification has automated evidence or a documented manual check. For SPEC-001: AT-001 and AT-011 are manual reviews; AT-002 … AT-005 are backend integration tests; AT-006 is a tracked-file and secret scan; AT-007 … AT-009 are browser and component tests; AT-010 is the CI run with an injected failure. | Confirmed | PLAN-001 §8; DES-003 TST-01 … TST-03; PLAN-001 (#9) |
| QA-03 | One documented local verification command runs the same checks as CI. | Confirmed | SPEC-001 FR-012; PLAN-001 §9; PLAN-001 (#9) |
| QA-04 | A failed build, test, lint, type or format check fails the pull request. | Confirmed | SPEC-001 FR-013 |
| QA-05 | Tests use disposable databases and invented data only; they never touch a developer's data or production secrets. | Confirmed | SPEC-001 NFR-001; PLAN-001 §8 |
| QA-06 | Toolchain versions are pinned in tracked files: the .NET SDK in `global.json`, Node 24 and the frontend lockfile, and container image tags. Images use an exact minor tag of the default (Debian) PostgreSQL image, never a floating tag or `-alpine`; Compose and Testcontainers use the same tag, which the local verification script checks. | Confirmed | DES-002 STK-01; DES-003 FTC-12; PLAN-001 §2; PLAN-001 (#9) |
| QA-07 | Formatting and style are checked by tools: `dotnet format --verify-no-changes` for C#, ESLint and Prettier for the frontend. | Confirmed | DES-002 CON-10; DES-003 FTC-11; PLAN-001 (#9) |

## 9. Superseded and changed decisions

| Before | Now | Source |
|---|---|---|
| Original ChatGPT Technical Design Document of 2026-10-30 (never exported, not recovered). | This document. | M; Section 2 |
| Home self-hosting, which the original Technical Design assumed. | Microsoft Azure on 2026-11-27; the home server again since 2026-12-10. | ADR-001; ADR-003 |
| SPEC-001 OQ-001: Milestone 1 scope in the original Technical Design unknown. | Resolved by the agreement in Section 6.3 (BND-01 … BND-05). | M |

## 10. Open questions

| ID | Question | Decide in |
|---|---|---|
| OQ-T01 | **Partly resolved 2026-11-29:** existing family photos must be imported (BND-06), in their own milestone after M7 (MIL-10). Still open: from which sources, roughly how many photos, and how imported photos get their date on the timeline, given that reading capture dates from photo metadata is out of scope for now (DES-001 OUT-06). | Maintainer, before the import milestone's specification |
| OQ-T02 | **Resolved 2026-11-29 (issue [#6](https://github.com/developzoneio/family-memories/issues/6)):** Windows 11 with WSL2 and Ubuntu 24.04 LTS; PostgreSQL in Docker Compose with native toolchains; GitHub Actions (ENV-01, ENV-02, ENV-06). The environment is native Windows 11 since 2026-12-10 ([ADR-002](../adr/ADR-002-windows-native-development.md)). | — |
| OQ-T03 | Where notifications, search and filter, and a possible video capability fit in the milestones. | DES-001 MS-06 (OQ-P17) |
| OQ-T04 | **Partly resolved 2026-12-14** (SEC-07, SPEC-005). Still open: retention and deleting accounts. | DES-001 OQ-P15 |

## 11. Change history

| Date | Version | Change |
|---|---|---|
| 2026-11-29 | 0.1.0 | First draft, written from scratch at the maintainer's request because the original Technical Design Document was not supplied or recovered (M). Overview document that links to the owning documents: system context, decision ownership, milestone map, the Milestone 1 boundary agreement that resolves SPEC-001 OQ-001 (GAP-05), environments and cross-cutting rules. Open questions OQ-T01 … OQ-T04; OQ-T01 partly resolved in session (importing existing family photos is required, BND-06, in its own milestone after M7, MIL-10). Pending maintainer review. |
| 2026-11-29 | 1.0.0 | Approved by the maintainer in session ("duyệt"). No content change from the reviewed draft. The Milestone 1 boundary agreement (Section 6.3) resolves SPEC-001 OQ-001 and closes GAP-05. Open questions OQ-T01 … OQ-T04 move to the milestone, issue or document named in Section 10. |
| 2026-11-29 | 1.1.0 | Synchronized with the maintainer decisions of issue #6, recorded in their owner `plan.md` (OWN-01g, OWN-02): ENV-01, ENV-02 and ENV-06 now Confirmed (Windows 11 with WSL2 and Ubuntu 24.04 LTS; PostgreSQL in Docker Compose with native toolchains; GitHub Actions); OWN-01g Confirmed; Section 6.1 rows updated; OQ-T02 resolved. No new decision. |
| 2026-11-29 | 1.2.0 | Confirmed the Milestone 1 proposals ratified with the SPEC-001 plan (issue #9, source `PLAN-001 (#9)`): ENV-04, QA-01 (backend part), QA-02, QA-03, QA-06 (exact Debian image tag, same in Compose and Testcontainers), QA-07 (C# part), SEC-06. No other change. |
| 2026-12-10 | 1.3.0 | Synchronized with [ADR-002](../adr/ADR-002-windows-native-development.md): ENV-01 and ENV-06 now name native Windows 11 instead of WSL2; OQ-T02 annotated. |
| 2026-12-10 | 1.4.0 | Synchronized with the approved SPEC-002 and its plan (issue #25): MIL-02, ENV-03, OPS-04 and OPS-05 Confirmed. |
| 2026-12-10 | 1.5.0 | ADR-003: OWN-01f, MIL-02 and ENV-03 name the home server; hosting notice added. |
| 2026-12-10 | 1.6.0 | Rows that named Azure synchronized with the approved SPEC-003 plan (issue #60). |
| 2026-12-11 | 1.7.0 | MIL-03 names the approved SPEC-004. |
| 2026-12-14 | 1.8.0 | SPEC-005 approved: CTX-05 Confirmed on the home server; MIL-04 names SPEC-005; SEC-07 and OQ-T04 partly decided. |
| 2026-12-17 | 1.9.0 | SPEC-006 approved: SEC-07 names the copy in Google Drive, not encrypted by Family Memories. |
| 2026-12-20 | 1.10.0 | SPEC-007 approved: MIL-05 names it. |
