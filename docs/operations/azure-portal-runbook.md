# Azure Portal Runbook

> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-10 (stated in session, issue #26)  
> **Implements:** [SPEC-002](../specs/002-azure-deployment/spec.md) FR-201, FR-202 and its
> [plan](../specs/002-azure-deployment/plan.md)  
> **Checked:** against Microsoft Learn on 2026-12-10. The SQL of Step 6 was run on a local PostgreSQL 18.7. **Not yet tried
> in the Azure Portal**; that happens in issue #28.

Creates the one Azure environment of Family Memories, and checks it for drift. **Do not start before issue #28:** Step 5
onwards costs money, about 49.40 USD per month.

How to use it:

- Follow the steps in order. Where the Portal offers a setting that is not listed, keep its default and add it here.
- Steps marked **[verify]** use a Portal label that Microsoft Learn did not confirm. Correct the text when you try them.
- **This repository is public.** Never write a real value from Section 1, a password or a screenshot showing one here,
  in an issue or in a pull request.

> **Deferred, 2026-12-10:** production runs on the maintainer's home server instead
> ([ADR-003](../adr/ADR-003-home-server-deployment.md)). This document is kept as the starting point if Azure returns. **Do not follow it now.**

## 1. Prepare

### 1.1 Values to choose and keep outside the repository

Keep these in your password manager:

| Placeholder | Meaning | Rule |
|---|---|---|
| `<suffix>` | Makes global names unique | 5 random lowercase letters or digits. Pick a new one whenever you rebuild. |
| `<custom-domain>` | Public address of the site | A subdomain you can edit in DNS |
| `<dns-provider>` | Where that DNS is managed | Record it, so the step can be repeated |
| `<alert-email>` | Receives alerts | |
| `<admin-password>` | PostgreSQL administrator | At least 24 random letters and digits |
| `<app-password>` | PostgreSQL application role | Different, same rule |

Letters and digits only: other characters can break the connection string.

### 1.2 Values produced along the way

Also record `<api-host>` (Step 7), `<site-host>` (Step 9), and the client, tenant and subscription IDs (Step 11).

### 1.3 Prerequisites

- An Azure subscription that can pay for resources, where you have the **Owner** role.
- Permission to register applications in its Microsoft Entra tenant (Step 11).
- Administrator access to the GitHub repository and to DNS at `<dns-provider>`.
- A working local environment (root `README.md`) and Docker Desktop, for Step 6.

### 1.4 Check availability before paying

In the Portal, open the create pages of Steps 5 and 7 **without creating anything**, and confirm that Southeast Asia
offers PostgreSQL **18** on **B1ms**, and Linux App Service **B1** with **.NET 10**. If not, stop: the plan must change
(risk R-204).

## 2. Create the environment

### Step 1 — Resource group

**Resource groups > Create.** Name `rg-family-memories-prod`, region **Southeast Asia**.

For a rebuild test (AT-201), use another group name and a new `<suffix>`.

### Step 2 — Budget

Do this first, so spending is watched from the start.

1. Open the resource group **> Budgets > Add**. Confirm that the scope is this resource group.
2. Name `budget-fm`, reset period **Monthly**, amount **60**. If the subscription is not billed in USD, use the
   equivalent and record it.
3. Add two alerts of type **Actual**: **90%** and **100%**, to `<alert-email>`.

A budget only sends email; **it does not stop spending**.

### Step 3 — Key Vault

1. **Create a resource > Key Vault > Create.** Resource group as above, name `kv-fm-<suffix>`, Southeast Asia, Standard.
2. Recovery options: **Enable purge protection**. This is permanent, and the name cannot be reused until the retention
   period ends (90 days by default).
3. Permission model: **Azure role-based access control** **[verify]**. Network: leave public access on, because the API
   has no virtual network; access is controlled by roles.
4. After creation: **Access control (IAM) > Add role assignment > Key Vault Secrets Officer**, assigned to yourself.

### Step 4 — Alert recipient

**Monitor > Alerts > Action groups > Create** **[verify]**. Name `ag-fm`, notification type **Email**, `<alert-email>`.
Confirm that the test email arrives.

### Step 5 — PostgreSQL server (cost starts here)

**Create a resource > Databases > Azure Database for PostgreSQL flexible server > Create.**

| Field | Value |
|---|---|
| Server name | `psql-fm-<suffix>` |
| Region | Southeast Asia |
| PostgreSQL version | 18 |
| Workload type | Development |
| Compute (under **Configure server**) | Burstable, **B1ms** |
| Storage | 32 GB, **autogrow off** |
| Backup | 7 days, locally redundant |
| High availability | Disabled |
| Authentication | PostgreSQL authentication only |
| Admin username / password | `fmadmin` / `<admin-password>` |
| Networking | **Public access (allowed IP addresses)**. Cannot be changed later |
| Allow Azure services | **Off**. It would admit other customers' servers too |
| Add current client IP | On; removed in Step 6 |

Check the estimated cost (about 23 USD per month) before **Create**.

### Step 6 — Database and application role

1. Open a SQL session from your computer. It asks for `<admin-password>`:

   ```powershell
   docker run --rm -it postgres:18.7 psql "host=psql-fm-<suffix>.postgres.database.azure.com dbname=postgres user=fmadmin sslmode=require"
   ```

2. Run these commands. `\password` asks for `<app-password>` without showing it:

   ```sql
   CREATE DATABASE family_memories;
   CREATE ROLE family_memories_app LOGIN;
   \password family_memories_app
   REVOKE CONNECT ON DATABASE family_memories FROM PUBLIC;
   GRANT CONNECT ON DATABASE family_memories TO family_memories_app;
   \connect family_memories
   GRANT USAGE ON SCHEMA public TO family_memories_app;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public
       GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO family_memories_app;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public
       GRANT USAGE, SELECT ON SEQUENCES TO family_memories_app;
   ```

3. Check that the role cannot change the schema. `SET ROLE` must succeed, and `CREATE TABLE` must fail with
   `permission denied for schema public`:

   ```sql
   GRANT family_memories_app TO fmadmin;
   SET ROLE family_memories_app;
   CREATE TABLE should_fail (id int);
   RESET ROLE;
   REVOKE family_memories_app FROM fmadmin;
   ```

4. Exit with `\q`, then delete your address under **Settings > Networking** and **Save**.
5. In the Key Vault: **Objects > Secrets > Generate/Import** **[verify]**. Name `database-connection-string`, value:

   ```text
   Host=psql-fm-<suffix>.postgres.database.azure.com;Database=family_memories;Username=family_memories_app;Password=<app-password>;SSL Mode=VerifyFull
   ```

### Step 7 — API (App Service)

1. **Create a resource > Web App.** Name `app-fm-<suffix>`, publish **Code**, runtime **.NET 10 (LTS)**, operating system
   **Linux**, Southeast Asia, new plan `asp-family-memories`, pricing **Basic B1**. No GitHub deployment, and no
   Application Insights: the API sends no telemetry.
2. Record the default hostname as `<api-host>`. The Portal adds a random part to it.
3. **Settings > Configuration > General settings**: HTTPS Only **On**; minimum TLS **1.2**; FTP state **Disabled**;
   SCM and FTP basic authentication **Off**; Always On **On**. Save.
4. **Settings > Identity > System assigned**: Status **On**. Save.
5. In the Key Vault: **Access control (IAM) > Add role assignment > Key Vault Secrets User**, assigned to the managed
   identity `app-fm-<suffix>`. Give it no other role.
6. Back in the app, **Settings > Environment variables** (called *Application settings* on some pages):

   | Name | Value |
   |---|---|
   | `ASPNETCORE_ENVIRONMENT` | `Production` |
   | `ConnectionStrings__Database` | `@Microsoft.KeyVault(VaultName=kv-fm-<suffix>;SecretName=database-connection-string)` |

7. Edit the second setting and confirm that the Key Vault reference shows as **resolved**. If not, wait a few minutes
   for the role to take effect. **Never paste the secret here instead.**

### Step 8 — Let the API reach the database

1. In the app, **Settings > Properties**, copy **Outbound IP Addresses** (not the *Additional* list).
2. In the PostgreSQL server, **Settings > Networking**, add one rule per address, with the same start and end:
   `app-01`, `app-02`, and so on. Save.
3. Confirm that no rule contains `0.0.0.0`.

Repeat this step whenever the plan tier changes or the app is re-created.

### Step 9 — Website (Static Web Apps)

1. **Create a resource > Static Web App.** Name `stapp-family-memories`, plan **Standard**, region **East Asia**,
   deployment source **Other**. If East Asia is not offered, stop: the specification names it.
2. Record the generated address as `<site-host>`.
3. **APIs >** *Production* **> Link**: backend type **Web App**, resource `app-fm-<suffix>`. This adds the identity
   provider *Azure Static Web Apps (Linked)* to the app, which blocks direct traffic. **Keep it.**
4. Check: `https://<api-host>/` must not show a page to an anonymous browser.

### Step 10 — Custom domain

1. At `<dns-provider>`, add a **CNAME** record from `<custom-domain>` to `<site-host>`.
2. In the static web app, **Settings > Custom domains > Add > Custom domain on other DNS**. Enter `<custom-domain>`,
   record type **CNAME**, **Add**.
3. Wait until it is validated. DNS can take from minutes to days. The certificate is free and automatic.

### Step 11 — Let GitHub deploy

1. **Microsoft Entra ID > App registrations > New registration**: name `github-family-memories-deploy`, single tenant, no
   redirect address. Record its client ID and tenant ID, and the subscription ID.
2. **Certificates & secrets > Federated credentials > Add credential**, scenario **GitHub actions deploying Azure
   resources**: organization `developzoneio`, repository `family-memories`, entity type **Environment**, value
   `production`. A wrong value saves without an error and fails only at deployment. Create **no** client secret.
3. In the App Service: **Access control (IAM) > Add role assignment > Website Contributor**, assigned to
   `github-family-memories-deploy`. Give it no other role.
4. In the static web app: **Overview > Manage deployment token**, copy the token.
5. In GitHub: **Settings > Environments > New environment** `production`. Allow deployments from branch `main` only.
   Add these **environment secrets**:

   | Secret | Value |
   |---|---|
   | `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | From item 1 |
   | `AZURE_WEBAPP_NAME` | `app-fm-<suffix>` |
   | `AZURE_STATIC_WEB_APPS_API_TOKEN` | From item 4 |
   | `CUSTOM_DOMAIN` | `<custom-domain>` |

The infrastructure is now complete. **Deploy the application (issue #29) before Step 12**: until then the health routes
do not exist and would raise false alerts.

### Step 12 — Monitoring (after the first deployment)

1. App Service **> Monitoring > Health check**: enable, path `/api/health/live`. Save.
2. Create a Log Analytics workspace `log-fm`, then Application Insights `appi-fm` using it, both in Southeast Asia.
3. `appi-fm` **> Availability > Add Standard test**:

   | Field | Value |
   |---|---|
   | Name / URL | `ready` / `https://<custom-domain>/api/health/ready` |
   | Method, expected response | GET, 200 |
   | Parse dependent requests | Off |
   | Retries; SSL certificate validity | On; On |
   | Frequency | 15 minutes **[verify]** |
   | Locations | 2, near Southeast Asia |

4. On the test, **… > Open Rules (Alerts) page**, edit the alert: **2 of 2** locations failing, action group `ag-fm`.
   Microsoft recommends five locations; two keep the cost at about 3.74 USD per month.

## 3. Settings checklist (drift audit)

Run after creation, and whenever something looks wrong. Copy the table into your notes, not into this file. Any "no" is
drift: fix the environment, or change the plan first and then this file.

| ID | Where | Expected |
|---|---|---|
| C-01 | Resource group | Holds only the resources of Section 2 and those Azure adds for them (such as alert rules) |
| C-02 | All resources | Southeast Asia, except the static web app in East Asia (NFR-204) |
| C-03 | Budget | 60 USD monthly; alerts at 90% and 100% |
| C-04 | Key Vault | RBAC; purge protection on |
| C-05 | Key Vault > IAM | Only you (Secrets Officer) and the app (Secrets User), apart from inherited Owner |
| C-06 | PostgreSQL | Version 18, B1ms, 32 GB, autogrow off, backup 7 days, no high availability |
| C-07 | PostgreSQL > Networking | Rules are exactly the app's outbound addresses; Azure services off; **no temporary rule left** |
| C-08 | PostgreSQL > Server parameters | `require_secure_transport` is on |
| C-09 | App Service plan | Linux, B1, one instance |
| C-10 | App Service > General settings | HTTPS only, TLS 1.2, FTP disabled, basic authentication off, Always On |
| C-11 | App Service > Environment variables | The connection string is a resolved Key Vault reference, not a value |
| C-12 | App Service > Authentication | *Azure Static Web Apps (Linked)* present |
| C-13 | App Service > Health check | `/api/health/live` |
| C-14 | App Service identity | `Key Vault Secrets User` on the vault and nothing else (NFR-203) |
| C-15 | `github-family-memories-deploy` | `Website Contributor` on the app only; one federated credential; no client secret |
| C-16 | Static web app | Standard; linked to the app; custom domain validated |
| C-17 | GitHub environment `production` | Branch `main` only; exactly the Step 11 secrets |
| C-18 | Availability test | Every 15 minutes, 2 locations, passing; alert goes to `ag-fm` |
| C-19 | Database | No real family data until authentication exists (NFR-201) |

## 4. Remove the environment

> **Warning: this permanently deletes the database and its backups.** Nothing can be restored afterwards.

1. Make sure you need no data. If in doubt, stop.
2. At `<dns-provider>`, delete the CNAME record **first**, so that nobody can claim the abandoned address.
3. Delete the resource group; the Portal asks you to type its name.
4. Delete the Entra app registration `github-family-memories-deploy` and the GitHub environment `production`.
5. The Key Vault stays soft-deleted until its retention ends and cannot be purged sooner. A rebuild needs a new `<suffix>`.

## 5. Sources

Microsoft Learn, read 2026-12-10:
[PostgreSQL create](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/quickstart-create-server) ·
[PostgreSQL firewall](https://learn.microsoft.com/en-us/azure/postgresql/network/how-to-networking-servers-deployed-public-access-add-firewall-rules) ·
[Key Vault create](https://learn.microsoft.com/en-us/azure/key-vault/general/quick-create-portal) ·
[Key Vault soft delete](https://learn.microsoft.com/en-us/azure/key-vault/general/soft-delete-overview) ·
[App Service settings](https://learn.microsoft.com/en-us/azure/app-service/configure-common) ·
[App Service basic authentication](https://learn.microsoft.com/en-us/azure/app-service/configure-basic-auth-disable) ·
[Key Vault references](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references) ·
[Static Web Apps with App Service](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-app-service) ·
[Static Web Apps, source Other](https://learn.microsoft.com/en-us/azure/static-web-apps/external-providers) ·
[custom domain](https://learn.microsoft.com/en-us/azure/static-web-apps/custom-domain-external) ·
[federated credentials](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-create-trust) ·
[availability tests](https://learn.microsoft.com/en-us/azure/azure-monitor/app/availability) ·
[budgets](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets)

## 6. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-10 | 0.1.0 | First draft (issue #26). |
| 2026-12-10 | 1.0.0 | **Approved** by the project maintainer (issue #26). Portal labels are corrected when the steps are tried (issue #28). |
