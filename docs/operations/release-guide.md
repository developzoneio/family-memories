# Release, Rollback and Restore Guide

> **Status:** **Approved v1.0.0** — project maintainer, 2026-12-10 (stated in session, issue #56)  
> **Implements:** [SPEC-002](../specs/002-azure-deployment/spec.md) FR-203, FR-204, FR-205, FR-211  
> **Environment:** created with the [Azure Portal runbook](azure-portal-runbook.md), which defines the `<placeholders>`

Commands run in **PowerShell 7** from the repository root. You need the [GitHub CLI](https://cli.github.com/), signed in.

**This repository is public.** Never put a password, a real address or an unredacted screenshot in an issue, a pull
request or a commit. The deployment log is public too: it can show the Azure-generated addresses, but not `<custom-domain>`.

> **Deferred, 2026-12-10:** production runs on the maintainer's home server instead
> ([ADR-003](../adr/ADR-003-home-server-deployment.md)). This document is kept as the starting point if Azure returns. **Do not follow it now.**

## 1. Release a version

1. Note what runs now, so you can return to it. Open `https://<custom-domain>/version.json` and keep the SHA.
2. Choose a commit of `main` with green CI, and take its full SHA:

   ```powershell
   gh run list --workflow ci.yml --event push --branch main --status success --limit 5 --json headSha,displayTitle
   ```

3. If the release adds a migration, do **Section 2 first**. To see whether it does:

   ```powershell
   git fetch origin
   git diff --name-only <running-sha> <new-sha> -- src/backend/FamilyMemories.Infrastructure/Migrations
   ```

   For the very first release, always do Section 2.
4. Deploy, and follow the run:

   ```powershell
   gh workflow run deploy.yml --ref main -f commit=<new-sha>
   gh run list --workflow deploy.yml --limit 1
   gh run watch <run-id> --exit-status
   ```

5. A green run has already checked `/version.json` and both health routes. Open the site once yourself.

The API restarts during a release, so expect a short interruption. For the API version, look in the App Service **Log
stream** for `Starting the API. Commit=`.

## 2. Apply a migration

Run it **before** the release. Every migration must keep the version that is running now working; a destructive change
is split over two releases.

1. In the Portal, PostgreSQL server **> Settings > Networking > Add current client IP address**. Name the rule
   `temporary` and save.
2. Run this. It asks for the server name and the administrator password, and keeps neither:

   ```powershell
   git switch --detach <new-sha>
   dotnet tool restore
   $server = Read-Host 'Server name (psql-fm-<suffix>)'
   $password = Read-Host 'Administrator password' -MaskInput
   try {
       $env:ConnectionStrings__Database = "Host=$server.postgres.database.azure.com;Database=family_memories;" +
           "Username=fmadmin;Password=$password;SSL Mode=VerifyFull"
       dotnet ef database update --project src/backend/FamilyMemories.Infrastructure `
           --startup-project src/backend/FamilyMemories.Api
   }
   finally {
       Remove-Item Env:ConnectionStrings__Database -ErrorAction Ignore
       Remove-Variable password, server -ErrorAction Ignore
       git switch -
   }
   ```

   It ends with `Done.` Running it again must report `The database is already up to date`.
3. **Delete the `temporary` rule** and save, even if the migration failed.

If the connection times out, the rule is missing or your address changed. If the certificate is refused, stop: do not
lower `SSL Mode`.

## 3. Roll back

| Problem | Action |
|---|---|
| The API or the site is broken | Section 1 step 4 with the previous SHA. Do not touch the database: the previous version works with the new schema |
| A migration is wrong, data is intact | Write a corrective migration and release it. Do not run `down` migrations in Azure |
| Data is lost or damaged | Section 4 |

## 4. Restore the database

A restore always creates a **new server**; the original is not changed. It can go back at most 7 days.

1. PostgreSQL server **> Overview > Restore**. Choose the restore point, name `psql-fm-<suffix>-restore`, same region.
   A second server costs money for as long as it exists.
2. Firewall rules are not copied. On the new server, add your current address as a rule named `temporary`.
3. Check the data. This must show the same migrations as the original:

   ```powershell
   docker run --rm -it postgres:18.7 psql "host=psql-fm-<suffix>-restore.postgres.database.azure.com dbname=family_memories user=fmadmin sslmode=require" -c 'SELECT * FROM "__EFMigrationsHistory"'
   ```

4. **If this is a drill:** delete the new server the same day. Stop here.
5. **If this is a real recovery:**
   1. Delete the `temporary` rule, and repeat runbook Step 8 for the new server. Confirm that Azure services are off.
   2. In the Key Vault, add a new version of `database-connection-string` with the new `Host`.
   3. The API can keep the old secret for up to 24 hours. Force it to read the new one: add any app setting, apply, then
      remove it and apply again.
   4. Confirm that `https://<custom-domain>/api/health/ready` returns 200.
   5. Keep the old server until you are sure, then delete it. Record the new server name with your other values.

## 5. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-10 | 0.1.0 | First draft (T2-106, issue #56). |
| 2026-12-10 | 1.0.0 | **Approved** by the project maintainer. Corrected when the procedures are first run in Azure (issues #29, #30). |
