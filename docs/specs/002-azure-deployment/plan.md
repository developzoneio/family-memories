# SPEC-002 — Technical Plan: Azure Deployment

> **Milestone:** 2 — Azure Deployment  
> **Source of truth:** [spec.md](spec.md) — SPEC-002 v1.0.1, approved 2026-12-10  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-10 (stated in session, issue #25)  
> **Version:** 1.0.0  
> **Last updated:** 2026-12-10

Azure resources are created only in Gate D (issue #28), from the reviewed runbook (issue #26).

> **Deferred, 2026-12-10:** production runs on the maintainer's home server instead
> ([ADR-003](../../adr/ADR-003-home-server-deployment.md)). This document is kept as the starting point if Azure returns. **Do not follow it now.**

## 1. Architecture

```text
Browser ── HTTPS ──> Static Web Apps Standard (East Asia)      <custom-domain>
                       |  static React files
                       |  /api/* (linked backend, 45-second limit)
                       v
                     App Service B1, Linux, .NET 10 (Southeast Asia)
                       |  accepts only traffic proxied by the linked static web app
                       |── managed identity ──> Key Vault (connection string)
                       v
                     PostgreSQL 18 Flexible Server B1ms (Southeast Asia)
                       firewall: App Service outbound addresses only

Application Insights test ── HTTPS ──> <custom-domain>/api/health/ready ── alert ──> maintainer email
```

## 2. Plan decisions

| ID | Decision | Why, and what was not chosen |
|---|---|---|
| OQ-205 | **Public access with firewall rules** that list only the App Service outbound addresses. "Allow access to Azure services" stays **off**. | No extra cost, and migrations can run from the maintainer's machine. A virtual network blocks that machine and cannot be undone by a restore. A private endpoint can be added to this server later; **review this before real family data (M4)**. |
| OQ-206 | The maintainer runs **`dotnet ef database update`** from a checkout of the commit being deployed, through a **temporary firewall rule** removed afterwards. | Same command as local development. A CI job would need the database password and the right to change the firewall. Replaces the migration-bundle proposal (Backend Design DAT-05). |
| OQ-207 | **App Service health check** on `/api/health/live`, **plus one Application Insights standard test** on `/api/health/ready` through the public address, with an email alert. | The health check alone misses a database outage (spec §8.2). The API does not send telemetry to Application Insights; the resource only hosts the test. |
| OQ-208 | **Recorded for the M4 media specification:** upload photos directly to Blob Storage, avoiding the 45-second limit (Backend Design MED-02). | Nothing is built in Milestone 2. |
| OQ-B06 | The API signs in with a **password stored in Key Vault**, using a database role separate from the administrator. | Matches FR-208. Microsoft Entra sign-in would remove the password but needs code to fetch tokens. |

## 3. Resources

One resource group. `<suffix>` is a short random value, because some names must be globally unique; the maintainer keeps
it, with `<custom-domain>`, outside this public repository.

| Resource | Name | Region | Settings that matter |
|---|---|---|---|
| Resource group | `rg-family-memories-prod` | Southeast Asia | Holds everything below |
| Key Vault | `kv-fm-<suffix>` | Southeast Asia | Azure RBAC; soft delete and purge protection on |
| PostgreSQL Flexible Server | `psql-fm-<suffix>` | Southeast Asia | Version 18; B1ms; 32 GB, storage autogrow off; backup 7 days, locally redundant; no high availability; TLS required |
| App Service plan | `asp-family-memories` | Southeast Asia | Linux, B1, one instance |
| App Service | `app-fm-<suffix>` | Southeast Asia | .NET 10; HTTPS only; minimum TLS 1.2; FTP and basic authentication off; Always On; health check `/api/health/live`; system-assigned identity |
| Static web app | `stapp-family-memories` | East Asia | Standard plan; App Service linked; custom domain |
| Log Analytics, Application Insights | `log-fm`, `appi-fm` | Southeast Asia | Hosts the standard test only |
| Action group, budget | `ag-fm`, `budget-fm` | — | Email to the maintainer |

App Service settings:

| Name | Value |
|---|---|
| `ASPNETCORE_ENVIRONMENT` | `Production` |
| `ConnectionStrings__Database` | Key Vault reference to secret `database-connection-string` |

If the Key Vault reference cannot be resolved, App Service passes the reference text itself to the API. Gate D must prove
that startup validation then fails without printing a secret.

## 4. Identity and secrets

| Identity | Access |
|---|---|
| App Service managed identity | `Key Vault Secrets User` on the vault; nothing else |
| GitHub deployment identity | `Website Contributor` on the App Service; nothing else. OpenID Connect, trusted only for the GitHub environment `production` |
| Maintainer | `Key Vault Secrets Officer` on the vault; owner of the subscription |
| Database administrator | Migrations only; password in the maintainer's password manager |
| Database role `family_memories_app` | Connect, read and write data; cannot change the schema |

- Static Web Apps deployment needs a **deployment token**: Microsoft documents no token-free mode. It is stored as a
  secret of the GitHub environment `production`, which accepts deployments from `main` only.
- The connection string uses `SSL Mode=VerifyFull`.
- Workflow logs of a public repository are public, so `<custom-domain>` is stored as a secret and GitHub masks it.
- `<custom-domain>` will still be discoverable: its certificate is listed in public certificate transparency logs.

## 5. Deployment, migration and rollback

**Pipeline changes (Gate D):**

1. `ci.yml` also runs on pushes to `main`. Today it runs on pull requests only, so merge commits have no CI result to check.
2. New `deploy.yml`, started manually with a commit SHA. It refuses a commit that is not on `main` or has no successful
   CI run, builds once, deploys the API and then the frontend, and checks both health routes through the public address.
3. `staticwebapp.config.json`: deep links load the app (Frontend Design OQ-F13).
4. **Version identification (FR-203):** the workflow writes the SHA to the frontend file `/version.json`; the API logs
   its SHA at startup. Health responses stay unchanged (SPEC-001 FR-005).

**Release procedure:**

1. Choose a commit on `main` with green CI.
2. If it contains a migration: add a firewall rule for the maintainer's current address, run the migration with the
   connection string in an environment variable entered as a masked prompt, then delete the rule.
3. Run `deploy.yml` with the SHA and confirm `/version.json`.

Migrations run before the code, so each must keep the previous version working; destructive changes are split over two
releases.

| Failure | Rollback |
|---|---|
| API or frontend | Run `deploy.yml` with the previous SHA; B1 has no slots, so expect a short interruption |
| Schema change | Usually none: the previous code still works. Otherwise a corrective migration |
| Data damage | Point-in-time restore to a new server; re-create its firewall rules, which are not copied; update the Key Vault secret; restart the API |

## 6. Monitoring, backup and cost

- **Readiness test:** every 15 minutes from 2 locations; alerts when both fail. Detection takes roughly 15 to 20 minutes.
- **Restore drill:** restore to a separate server, check the migration history, delete the server the same day.

| Item | USD per month |
|---|---|
| Base (spec §8.1) | 45.54 |
| Standard test: 5,760 runs at 0.00065 | 3.74 |
| Alert rule | 0.10 |
| **Total** | **about 49.40** |

Budget **60 USD**, with alerts at **90% (54 USD)** and 100%. An 80% alert (48 USD) is below normal spending and would fire
every month, so the maintainer raised it to 90% when approving this plan (spec v1.0.1).

## 7. Traceability

| Requirement | Design | Evidence |
|---|---|---|
| FR-201, FR-202, NFR-204, NFR-205 | §3; runbook and checklist (#26) | AT-201, AT-202 |
| FR-203, NFR-206 | §5 | AT-203 |
| FR-204 | §2 OQ-206, §5 | AT-204 |
| FR-205 | §5 rollback | AT-205 |
| FR-206 | §3 | AT-206 |
| FR-207 | §1; same paths as SPEC-001 | AT-207 |
| FR-208, NFR-202, NFR-203 | §4 | AT-208 |
| FR-209 | §2 OQ-205 | AT-209 |
| FR-210 | §2 OQ-207, §6: stop the database, expect 503 and an email | AT-210 |
| FR-211 | §6 | AT-211 |
| FR-212 | §6 | AT-212 |
| NFR-201 | No write endpoints exist; checked with the settings checklist | AT-202 |

## 8. Risks

| ID | Risk | Response |
|---|---|---|
| R-201 | App Service outbound addresses are shared with other Azure customers | Strong password and TLS; review before M4 (OQ-205) |
| R-202 | Outbound addresses change when the plan tier changes or the app is re-created | Checklist item; readiness turns 503 and alerts |
| R-203 | The temporary firewall rule is left open | Release step and checklist item |
| R-204 | .NET 10, PostgreSQL 18 or B1ms is not offered in the Portal | Check at runbook time (#26), before paying |

## 9. References

Microsoft Learn, read 2026-12-10:
[Key Vault references](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references) ·
[App Service with Static Web Apps](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-app-service) ·
[PostgreSQL public access](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-networking-public) ·
[PostgreSQL backup](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-backup-restore) ·
[App Service addresses](https://learn.microsoft.com/en-us/azure/app-service/overview-inbound-outbound-ips) ·
[Availability tests](https://learn.microsoft.com/en-us/azure/azure-monitor/app/availability) ·
[Deploy with GitHub Actions](https://learn.microsoft.com/en-us/azure/app-service/deploy-github-actions)

## 10. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-10 | 0.1.0 | First draft. |
| 2026-12-10 | 1.0.0 | **Approved** by the project maintainer (issue #25), with the first budget alert at 90%. |
