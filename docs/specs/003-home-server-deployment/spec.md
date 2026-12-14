# SPEC-003 — Home Server Deployment

> **Project:** Family Memories  
> **Milestone:** 2 — Deployment (replaces the deferred SPEC-002)  
> **Status:** **Approved** — 2026-12-10, project maintainer; v1.1.0 is approved when the maintainer merges the pull request of issue #66 (manual backup); v1.2.0 approved with SPEC-005, 2026-12-14  
> **Version:** 1.2.0  
> **Created:** 2026-12-10  
> **Specification owner:** Project maintainer  
> **Decision basis:** [ADR-003](../../adr/ADR-003-home-server-deployment.md)

## 1. Intent

Run the Family Memories foundation on the maintainer's home server, so the family can open it over HTTPS from a phone or
computer anywhere, and the maintainer can install, update, back up and recover it with **as few parts as possible**.

This specification defines observable outcomes. The maintainer chose Docker (OQ-304); the details belong in `plan.md`.

## 2. Context

- **Decided (ADR-003):** a separate Windows computer is the server; Cloudflare Tunnel publishes it at `<custom-domain>`;
  backups go to an external drive now, and to the cloud later. Azure is deferred.
- **Server:** Windows 11, 16 GB of memory, 1 TB free on a hard disk (OQ-301).
- **Ready:** SPEC-001 is implemented and verified. From the Azure preparation, the API already logs its commit at
  startup, and CI runs on every commit of `main`.
- **The real domain stays out of this public repository,** which writes `<custom-domain>`.

## 3. User stories (prioritized)

### US-301 — Set up the server from a runbook (P1)

As the maintainer, I want step-by-step instructions, so I can set up the server, or replace it, without relying on memory.

1. **Given** a Windows computer and the runbook, **when** I follow it in order, **then** the application runs, and no step
   needs a value that is only in someone's head.
2. **Given** a running server, **when** I compare it with the settings checklist, **then** any difference is detected.

### US-302 — Release a version (P1)

As the maintainer, I want to install a chosen commit and go back if it fails.

1. **Given** a commit that passed CI, **when** I follow the release procedure, **then** the frontend and API of that commit
   are running.
2. **Given** a release with a migration, **when** I apply it, **then** the schema is upgraded by an explicit step, never at
   startup.
3. **Given** a failed release, **when** I roll back, **then** the previous version runs again.

### US-303 — Reach the application (P1)

As a family member, I want to open the application from anywhere.

1. **Given** a phone on mobile data, **when** I open `https://<custom-domain>`, **then** the app loads with a valid
   certificate, and HTTP is redirected or refused.
2. **Given** the address of a page inside the app, **when** I open it directly, **then** the app loads.

### US-304 — Keep the home safe (P1)

As the maintainer, I want the server to expose only the application.

1. **Given** the home router, **when** I review it, **then** no port is forwarded for Family Memories.
2. **Given** another computer on the home network, **when** it connects to the API or database port of the server,
   **then** it is refused.
3. **Given** the repository and CI logs, **when** I search them, **then** they hold no secret and no real domain name.

### US-305 — Keep it running and recoverable (P1)

As the maintainer, I want to bring it back easily after a power cut, to know when it is down, and to restore the database.

1. **Given** the server restarted, **when** the maintainer signs in and starts Docker, **then** the application comes back
   with no other step. Until then the site is down.
2. **Given** the server, home power or home internet is down, **when** monitoring runs, **then** I am alerted.
3. **Given** a backup on the external drive, **when** I follow the restore procedure, **then** the data is back.
4. **Given** a backup failed, the drive is unplugged, or no backup was made for a week, **when** monitoring runs, **then** I am alerted.

## 4. Functional requirements

| ID | Requirement | Story |
|---|---|---|
| FR-301 | The repository MUST contain a runbook that sets up the server, in order. | US-301 |
| FR-302 | The runbook MUST include a settings checklist that detects drift. | US-301 |
| FR-303 | A release MUST be traceable to one Git commit that passed CI, and the running version MUST be identifiable. | US-302 |
| FR-304 | Migrations MUST be applied by an explicit, documented step. | US-302 |
| FR-305 | Rollback of the application and of a schema change MUST be documented. | US-302 |
| FR-306 | The application MUST be served only over HTTPS at `<custom-domain>`, with a valid certificate. | US-303 |
| FR-307 | Liveness and readiness MUST keep their SPEC-001 meaning at the public address, and the frontend status check MUST work there. | US-303 |
| FR-308 | Opening the address of any page of the app directly MUST load the app. | US-303 |
| FR-309 | No inbound router port may be opened. | US-304 |
| FR-310 | The API and the database MUST accept connections from the server itself only. | US-304 |
| FR-311 | Secrets MUST be stored outside the repository and be readable only by administrators and the account that needs them. | US-304 |
| FR-312 | After a reboot, starting Docker MUST bring back every part of the application with no other step. The maintainer starts Docker by hand; the site may stay down until then. | US-305 |
| FR-313 | A readiness failure, or loss of the server, power or internet, MUST alert the maintainer. The check therefore runs outside the home. | US-305 |
| FR-314 | The database MUST be backed up to the external drive before each release and at least weekly. The maintainer runs the backup by hand. A failed backup, or no backup for a week, MUST alert the maintainer. This is decided again before real family data is stored (Milestone 3). From Milestone 4, the same backup also copies new photo originals (SPEC-005 FR-515). | US-305 |
| FR-315 | The restore procedure MUST be documented and tested once. | US-305 |

## 5. Nonfunctional and security requirements

| ID | Requirement |
|---|---|
| NFR-301 | **No real family data before authentication,** as in SEC-01: none until Milestone 3 is implemented, real use from Milestone 4. |
| NFR-302 | **No secrets and no real domain name** in Git, issues or CI logs. |
| NFR-303 | **Least privilege:** the API does not run as an administrator, and its database role cannot change the schema. |
| NFR-304 | **Simplicity:** every program running on the server for Family Memories is justified by a requirement in the plan. |
| NFR-305 | **Reproducibility:** another person can rebuild the server from the runbook. |
| NFR-306 | **Local development unaffected:** the SPEC-001 workflow needs neither the server nor Cloudflare. |
| NFR-307 | **A backup outside the house** MUST exist before real family photos are stored. It is not part of this specification. |

## 6. Boundary and non-goals

**Included:** one server, runbook, release and rollback, HTTPS through Cloudflare Tunnel, restart with Docker, outage alert,
manual database backup and a restore test.

**Excluded:** authentication and family membership (Milestone 3), photo upload and storage (Milestone 4), cloud backup,
Azure (SPEC-002, deferred), staging, automatic deployment on merge, and real family data.

## 7. Acceptance tests

| Test ID | Evidence required | Covers |
|---|---|---|
| AT-301 | The server is set up by following the runbook, and every deviation is corrected in it | FR-301, NFR-305 |
| AT-302 | The settings checklist finds no drift; it confirms that no family data is stored and why each program runs | FR-302, NFR-301, NFR-304 |
| AT-303 | A known commit is released and identified as that commit; the local verification command passes without the server | FR-303, NFR-306 |
| AT-304 | The migration step runs twice; the second run is a no-op | FR-304 |
| AT-305 | A rollback is performed once and the app works | FR-305 |
| AT-306 | On mobile data, HTTPS works with a valid certificate and HTTP is redirected or refused | FR-306 |
| AT-307 | Health routes return SPEC-001 results at the public address; stopping the database gives 503 on ready; the status check works | FR-307 |
| AT-308 | A page inside the app opens directly | FR-308 |
| AT-309 | The router forwards no port; another home computer cannot connect to the API or database | FR-309, FR-310 |
| AT-310 | Secrets are unreadable to an ordinary Windows account; the API account and database role have no extra rights; the repository and CI logs hold no secret or real domain name | FR-311, NFR-302, NFR-303 |
| AT-311 | After a reboot, the maintainer only signs in and starts Docker, and the app works at the public address | FR-312 |
| AT-312 | Disconnecting the server from the internet produces an alert | FR-313 |
| AT-313 | A backup run by hand appears on the external drive and turns the backup alert green; running it with the drive unplugged produces an alert | FR-314 |
| AT-314 | A backup is restored to a separate database and checked | FR-315 |

NFR-307 is checked by the Milestone 4 specification.

## 8. Open questions

| ID | Question | Owner |
|---|---|---|
| OQ-301 | **Resolved 2026-12-10:** Windows 11, 16 GB of memory, 1 TB free on a hard disk. Original question: which Windows version, how much memory and disk? | Maintainer |
| OQ-302 | **Resolved 2026-12-10: yes, it already uses Cloudflare DNS** (checked by name server lookup), so nothing moves. Original question: does the parent domain of `<custom-domain>` use Cloudflare DNS, and may it be moved there? The Free plan cannot take over a subdomain alone: subdomain setup is for Enterprise, CNAME setup for Business and above. | Maintainer |
| OQ-303 | **Resolved 2026-12-10: no.** The site is open to anyone who knows the address until Milestone 3; it shows only the shell and the health status, and stores no family data (NFR-301). Original question: should Cloudflare Access protect the site until then? | Maintainer |
| OQ-304 | **Resolved 2026-12-10: Docker.** Original question: Windows services or Docker? | Maintainer |
| OQ-305 | How does a release reach the server? **Proposed:** GitHub builds an image for the commit, and the maintainer runs a script on the server that fetches it. A self-hosted GitHub runner is risky, because this repository is public. | Plan |
| OQ-306 | Which service outside the home checks the site (FR-313)? | Plan |
| OQ-307 | Backup time, number of copies kept, and encryption of the drive. | Plan |
| OQ-308 | **Resolved 2026-12-10:** the maintainer starts Docker by hand after a power cut or reboot (FR-312). Original question: how does Docker start after a reboot with nobody signed in? | Maintainer |

## 9. Dependencies

- SPEC-001 implemented and verified (done).
- ADR-003 accepted (done).
- OQ-301 to OQ-304 answered and the specification approved (done).

## 10. Change control

Approved on 2026-12-10. Approval authorizes `plan.md`, the runbook and `tasks.md`, but no change to the server, router or
DNS yet. A change to a requirement needs a new version and the maintainer's approval.

| Date | Version | Change |
|---|---|---|
| 2026-12-10 | 0.1.0 | First draft (ADR-003). |
| 2026-12-10 | 0.2.0 | Maintainer answers: server hardware (OQ-301), no access gate before Milestone 3 (OQ-303), Docker (OQ-304). Cloudflare DNS confirmed (OQ-302). OQ-308 added for the plan. |
| 2026-12-10 | 1.0.0 | **Approved.** FR-312, US-305 and AT-311 changed: the maintainer starts Docker by hand after a reboot (OQ-308). |
| 2026-12-13 | 1.1.0 | FR-314, US-305 item 4, AT-313 and the boundary: the backup is run by hand, before each release and at least weekly, instead of daily, by decision of the maintainer (issue #66). The external drive also holds the maintainer's own files, so it is not renamed or reformatted. Decided again before Milestone 3. |
| 2026-12-14 | 1.2.0 | FR-314: from Milestone 4 the backup also copies new photo originals, by the approval of SPEC-005. |
