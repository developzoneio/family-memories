# SPEC-003 — Technical Plan: Home Server Deployment

> **Milestone:** 2 — Home Server Deployment  
> **Source of truth:** [spec.md](spec.md) — SPEC-003 v1.0.0, approved 2026-12-10  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-10 (stated in session, issue #60); v1.1.0 decided by the maintainer 2026-12-13 (issue #66)  
> **Version:** 1.1.0  
> **Last updated:** 2026-12-13

This plan changes nothing on the server. The server is set up in Gate D, from a reviewed runbook.

## 1. Architecture

```text
Browser ── HTTPS ──> Cloudflare  (<custom-domain>)
                        ^
                        | outbound tunnel; no router port is opened
┌───────────────────────┼──── Home server: Windows 11, Docker Desktop ──────┐
│  cloudflared ─────────┘                                                   │
│      |  http://app:8080, inside Docker only                               │
│      v                                                                    │
│  app: ASP.NET Core; serves the React files and /api                       │
│      v                                                                    │
│  db: PostgreSQL 18.7, data in a Docker volume                             │
│                                                                           │
│  Two Windows scheduled tasks: health ping, database backup ──> external   │
└──────────────────────────|─────────────────────────────────────── drive ──┘
                           v
                    Healthchecks.io ── email when the pings stop ──> maintainer
```

## 2. Plan decisions

| ID | Decision | Why, and what was not chosen |
|---|---|---|
| OQ-305 | **CI builds one image per commit of `main`,** after every check passes, and publishes it to GitHub Container Registry, tagged with the commit SHA. On the server, the maintainer runs `release.ps1 <sha>`. | An image exists only if its commit passed CI. The server needs no Git, .NET or Node. The image is public like the code and holds no secret. A self-hosted GitHub runner is unsafe with a public repository. |
| OQ-306 | **Healthchecks.io, free plan, as a "dead man's switch".** Every 5 minutes the server opens the readiness address through `<custom-domain>` and, only if it is healthy, sends a ping. If pings stop for 15 minutes, Healthchecks.io emails the maintainer. | The alarm is outside the home, so it works when the server, power or internet is down (FR-313). The same service watches the backup. A service that calls the site from outside would also need to know `<custom-domain>` and could not watch backups. |
| OQ-307 | **Daily at 03:00, keep 30 copies, on the external drive labelled `FM-BACKUP`.** A missed run starts as soon as possible. **The drive is not encrypted in Milestone 2** (maintainer, 2026-12-13). | The database is tiny in Milestone 2. Not encrypting: the backups hold names and hashes that give no access (SPEC-004 NFR-402), and no photos (NFR-409); the drive stays at home. BitLocker (Windows 11 Pro) was the earlier choice; encryption is decided again before Milestone 4 stores real photos. |
| DEP-01 | **The API serves the frontend files.** | One address and one container, no CORS. A separate web server would be one more program to maintain (NFR-304). |
| DEP-02 | **Delete `deploy.yml` and `staticwebapp.config.json`.** | They work only with Azure. Git history keeps them. |

## 3. What runs on the server

| Program | Why it is needed |
|---|---|
| Docker Desktop | Runs the containers (OQ-304) |
| `cloudflared` container | HTTPS without opening a port (FR-306, FR-309) |
| `app` container | The application (FR-307, FR-308) |
| `db` container | The database |
| Task *health ping* | Outage alert (FR-313) |
| Task *database backup* | Backup and its alert (FR-314) |

- **No container publishes a port,** so nothing on the home network, or on the server itself, can reach the API or the
  database directly (FR-310).
- **Restart policy `always`:** starting Docker brings back all three containers (FR-312).
- All versions are pinned. `db` uses the same PostgreSQL image as development and tests, and the repository check is
  extended to enforce it.
- Windows never sleeps. Both tasks run while the server account is signed in, as Docker Desktop requires, so no Windows
  password is stored.
- The HTTP-to-HTTPS redirect is a Cloudflare rule for `<custom-domain>` **only**: the zone-wide switch would change the
  other sites of the parent domain.

## 4. Secrets

One folder outside the repository, readable only by administrators and the account that runs Docker. Docker mounts each
file into the one container that needs it.

| File | Used by |
|---|---|
| Database administrator password | `db`, migration |
| Database application connection string | `app`; its role cannot change the schema (NFR-303) |
| Tunnel token | `cloudflared` |
| Ping addresses, and `<custom-domain>` | The two tasks and `release.ps1` |

The application container does not run as root. The maintainer creates every secret; none passes through GitHub.

## 5. Release, migration and rollback

`release.ps1 <sha>` does the following and stops at the first failure:

1. Download the image of that commit.
2. Back up the database.
3. Run the migration program contained in the image. It does nothing when the schema is already up to date (FR-304).
4. Start the new version. Expect a few seconds of interruption.
5. Check `/version.json` and both health routes at `<custom-domain>`.

| Failure | Rollback |
|---|---|
| The application | `release.ps1 <previous-sha>` |
| A schema change | Usually none: each migration keeps the previous version working. Otherwise a corrective migration |
| Damaged data | Restore the last backup, following the runbook |

## 6. Code changes (Gate D)

1. API: serve the React files; unknown addresses return the app, except under `/api`, which still return 404.
2. `Dockerfile`: frontend, API and migration program in one image; production Compose file.
3. `ci.yml`: a job that publishes the image, on pushes to `main` only. It alone can write packages.
4. Scripts: `release.ps1`, `backup.ps1`, `ping.ps1`.
5. Delete the Azure files (DEP-02).

Local development does not change (NFR-306).

## 7. Traceability

| Requirement | Design | Evidence |
|---|---|---|
| FR-301, FR-302, NFR-305 | Runbook and checklist | AT-301, AT-302 |
| FR-303, NFR-306 | §2 OQ-305, §5, §6 | AT-303 |
| FR-304 | §5 | AT-304 |
| FR-305 | §5 | AT-305 |
| FR-306 | §1, §3 | AT-306 |
| FR-307, FR-308 | §2 DEP-01, §6 | AT-307, AT-308 |
| FR-309, FR-310 | §3 | AT-309 |
| FR-311, NFR-302, NFR-303 | §4 | AT-310 |
| FR-312 | §3 | AT-311 |
| FR-313 | §2 OQ-306 | AT-312 |
| FR-314 | §2 OQ-307 | AT-313 |
| FR-315 | §5; runbook | AT-314 |
| NFR-301, NFR-304 | §3 | AT-302 |
| NFR-307 | Not in this milestone | Milestone 4 |

## 8. Risks

| ID | Risk | Response |
|---|---|---|
| R-301 | Windows Update restarts the server; the site stays down until Docker is started | The alert arrives within about 20 minutes; the runbook sets active hours |
| R-302 | One disk holds the database | Daily backup on another drive; up to one day of data can be lost |
| R-303 | A permanently connected drive is exposed to ransomware and power surges | Cloud backup before real photos (NFR-307) |
| R-304 | Cloudflare's Free plan limits an upload to 100 MB | Decided in the Milestone 4 media specification |
| R-305 | The Healthchecks.io pricing page does not state that the free plan includes email alerts | Confirm when signing up; AT-312 proves it |

## 9. References

[Cloudflare Tunnel run parameters](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/configure-tunnels/cloudflared-parameters/run-parameters/) ·
[PostgreSQL Docker image](https://hub.docker.com/_/postgres) ·
[Healthchecks.io pricing](https://healthchecks.io/pricing)

## 10. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-10 | 0.1.0 | First draft. |
| 2026-12-10 | 1.0.0 | **Approved** by the project maintainer. Windows 11 Pro confirmed, so the drive uses BitLocker. |
| 2026-12-13 | 1.1.0 | OQ-307: the backup drive is not encrypted in Milestone 2, by decision of the maintainer (issue #66). Encryption is decided again before Milestone 4. |
