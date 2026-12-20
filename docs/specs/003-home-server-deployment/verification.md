# SPEC-003 — Implementation Verification Report

> **Specification:** [`spec.md`](./spec.md) — SPEC-003 v1.1.0, approved  
> **Version:** 0.2.0 (draft)  
> **Status:** **Draft — evidence incomplete.** Ten of fourteen acceptance tests pass; four wait for the maintainer
> (Section 5)  
> **Verified:** 2026-12-13 and 2026-12-14, on the home server running commit
> [`4717ed8`](https://github.com/developzoneio/family-memories/commit/4717ed86d9fd2dbc8530d7b2f07a111467392770), server
> files at [`c2d2a3c`](https://github.com/developzoneio/family-memories/commit/c2d2a3c), runbook v1.4.1; repeated in part on 2026-12-20 on commit
> [`80ceef5`](https://github.com/developzoneio/family-memories/commit/80ceef52b354912e73334fd97601a18f0b18d05f), runbook v1.10.0  
> **Tasks:** T3-501, T3-502, T3-503 (issue [#68](https://github.com/developzoneio/family-memories/issues/68))

This repository is public. The evidence names no address, domain name or secret: `<custom-domain>` stands for the
site's address, and `<backup-folder>` for the folder on the external drive.

## 1. Result

**Not yet accepted.** AT-301, AT-303 … AT-308, AT-310, AT-313 and AT-314 pass. AT-302 and AT-309 wait for the
router review, and AT-302 also for one confirmation; AT-311 and AT-312 wait for a maintenance window (Section 5).

| Check | Result |
|---|---|
| CI of the released commit | [Green run](https://github.com/developzoneio/family-memories/actions/runs/48765628393) at `4717ed8`: Repository checks, Backend, Frontend, Browser tests, Production image and *Publish the image* all succeeded |
| `scripts/verify.sh repository` on `4717ed8` | Exit 0, run on the server on 2026-12-14: one PostgreSQL tag (`postgres:18.7`) everywhere, no leaks found |
| `scripts/verify.sh` backend, frontend and browser groups | The CI run above. The server has no .NET SDK or Node, so the maintainer accepted CI as the evidence for these groups |
| Released commit on the server | `/version.json` shows `4717ed8…` at the public address and inside the container; the image tag is the same SHA |
| Repeated on 2026-12-20 for `80ceef5` | [Green CI run](https://github.com/developzoneio/family-memories/actions/runs/50500517084) with the same jobs and *Home server scripts*; `scripts/verify.sh repository` exits 0 on the server; `/version.json` at the public address and the image tag show `80ceef5…` |

## 2. Acceptance evidence

"#66" and "#67" are the issues of Slices 3 and 4, where the maintainer recorded each task. Times are +07:00.

| ID | Result | Evidence |
|---|---|---|
| AT-301 | Pass | T3-304 ([#66](https://github.com/developzoneio/family-memories/issues/66#issuecomment-7671232353)): the server was set up by following the runbook; every deviation was corrected in it (runbook v1.2.0 … v1.4.0, PRs #87, #88, #90, #91), and Steps 1 to 9 have no **[verify]** mark left. |
| AT-302 | **Pending** | Checklist run on 2026-12-14 and again on 2026-12-20 on `80ceef5` (Section 3). C-13, skipped the first time, now holds. **Open:** C-06 (router) with AT-309, and the confirmation for C-16. |
| AT-303 | Pass | Commit `4717ed8` passed CI and was released; `/version.json` and the image tag identify it (C-14). The local verification command needs neither the server nor Cloudflare: CI runs it on GitHub's runners (NFR-306). |
| AT-304 | Pass | T3-404 ([#67](https://github.com/developzoneio/family-memories/issues/67#issuecomment-7670059479), 2026-12-13): on the return to the first commit, the migration step reported nothing to do. |
| AT-305 | Pass | T3-404 (same comment): a second commit was released, then the first again, and `/version.json` showed the first SHA again; the maintainer recorded the drill as passed. |
| AT-306 | Pass | T3-303 ([#66](https://github.com/developzoneio/family-memories/issues/66#issuecomment-7668916506), 2026-12-13): on mobile data, HTTPS with a valid certificate. Rechecked 2026-12-14: `http://` answers 301 to `https://` on the same host, and the Cloudflare rule `family-memories-https` is on for `<custom-domain>` only (C-10). |
| AT-307 | Pass | T3-303: the status shows connected at the public address. Database drill (T3-402, [#67](https://github.com/developzoneio/family-memories/issues/67#issuecomment-7690601540), 2026-12-14): with `db` stopped at 13:31, `ready` returned 503 and `live` 200, at the public address and locally; both returned 200 again after `db` started at 14:03. |
| AT-308 | Pass | T3-303: on mobile data, a page inside the app opened directly. |
| AT-309 | **Pending** | T3-405. A first test from another home computer found a port of another application on the same server open; it was not part of Family Memories (whose containers publish no port, C-02), and it is now closed. **Repeated on 2026-12-20 at 13:07** from another home computer: 8080 and 5432 failed over IPv4 and over each of the three IPv6 addresses in use, while a port of another application, tried as a control, connected every time. **Open:** the router review (C-06). |
| AT-310 | Pass | **2026-12-20 at 13:10** (T3-501): a temporary ordinary Windows account could list `C:\Windows`, but was refused on `C:\FamilyMemories`, on its folder `secrets` and on a secret file; the account and its profile were then deleted. The secrets folder allows only the maintainer, Administrators and SYSTEM (C-05); the app runs as `uid=1654(app)` (C-04); the role `family_memories_app` cannot create anything (C-15); no secret and no real domain name in the repository or the CI logs (Section 4). |
| AT-311 | **Not run** | T3-403, planned for a maintenance window. |
| AT-312 | **Not run** | T3-402 internet disconnect drill, planned for a maintenance window. |
| AT-313 | Pass | T3-401 ([#67](https://github.com/developzoneio/family-memories/issues/67#issuecomment-7689460865)): a backup run by hand appeared on the external drive and turned the `backup` check green. Backup drive drill (T3-402, [#67](https://github.com/developzoneio/family-memories/issues/67#issuecomment-7670454566), 2026-12-13): with the drive unplugged, `backup.ps1` failed at 17:01:25 and the `backup` **down** email came the same second; the rerun at 17:03:49 succeeded and the check was **up** at 17:03:51. |
| AT-314 | Pass | T3-404 ([#67](https://github.com/developzoneio/family-memories/issues/67#issuecomment-7669436748), 2026-12-13): a backup was restored to a separate database; its migrations and row counts matched, and the copy was deleted. |

## 3. Settings checklist (T3-501)

Run read-only on 2026-12-14, about 15:20, by runbook Section 6, and repeated on 2026-12-20, about 12:57, on `80ceef5`.
Unless a row says otherwise, the second run gave the same result. C-19 … C-22 belong to SPEC-006 and do not apply before
its setup (T6-303).

| ID | Result | Observed |
|---|---|---|
| C-01 | Holds | Exactly `app`, `db` and `cloudflared`, all running; `app` and `db` healthy |
| C-02 | Holds | No `->` on any of the three. Other applications on the same server publish ports of their own; see AT-309 |
| C-03 | Holds | Restart policy `always` on all three |
| C-04 | Holds | `uid=1654(app)` |
| C-05 | Holds | `C:\FamilyMemories` and `secrets`: inheritance off; only the maintainer, Administrators and SYSTEM; no secret file with another entry |
| C-06 | **Open** | Router review, with AT-309. Not done on 2026-12-20, by decision of the maintainer |
| C-07 | Holds | *Expose daemon on tcp://localhost:2375* not set; nothing listens on 2375 |
| C-08 | Holds | On mains power: sleep and hibernate *never* |
| C-09 | Holds | The tunnel has one route, `<custom-domain>` to `http://app:8080`, plus cloudflared's required catch-all (404) |
| C-10 | Holds | `family-memories-https` is on, for `<custom-domain>` only (maintainer, 2026-12-14); `http://` answers 301 to `https://`, also on 2026-12-20 |
| C-11 | Holds | `site` and `backup` green, email on (maintainer, 2026-12-14; not looked at again on 2026-12-20). `cloud` follows with SPEC-006 |
| C-12 | Holds | Only `Family Memories - Health ping`, every 5 minutes, last result `0x0`, no missed run; no `Family Memories - Backup` (the other tasks named *Backup* belong to Windows) |
| C-13 | Holds | Skipped on 2026-12-14, because the drive was not reachable. On 2026-12-20: the newest backup was written that day at 12:36, and there are 14 |
| C-14 | Holds | `/version.json` shows `4717ed8…`; on 2026-12-20 `80ceef5…` |
| C-15 | Holds | `family_memories_app`: no CREATE on the database or the schema `public`; not superuser, no CREATEDB or CREATEROLE; member of no role; owns no table |
| C-16 | **Open** | Held on 2026-12-14: `members` with the Admin and one revoked test member with a placeholder name (maintainer), `sessions` 2 rows, no other data. On 2026-12-20: 2 members, 4 sessions and 1 photo of 2026-12-16; the maintainer has not yet confirmed that the photo is invented |
| C-17 | Holds | 2026-12-20: the photo folder has the same protection as C-05; uploads and deletions work |
| C-18 | Holds | 2026-12-20: 581 GiB free on the photo disk and 207 GiB on the backup drive; no message on the Admin page (maintainer) |

## 4. Repository audit (T3-502)

Done on 2026-12-14, on the released commit `4717ed8`, and repeated on 2026-12-20 for `80ceef5` (last row).

| Search | Result |
|---|---|
| gitleaks on the tracked files (`scripts/verify.sh repository`) | No leaks found |
| gitleaks on the whole Git history, every branch | No leaks found in the 66 commits that change files (the 47 merge commits add no content of their own) |
| gitleaks on the logs of all 58 CI runs | One finding, a false positive: the app prints the SHA of GitHub's temporary merge commit of a pull request at start-up (`Starting the API. Commit=…`) |
| Search of the same logs for private keys, connection-string passwords, bearer tokens, ping and tunnel addresses | Nothing found; values masked by GitHub appear only as `***` |
| The real domain name, read from the server's secret file and never printed | Found in no file, no version of any file, no commit message and no CI log |
| The parent domain of the real domain name | Found only in the e-mail address of the commit author and committer. **Accepted by the maintainer:** the site's address cannot be read from it |
| **Repeated on 2026-12-20** for `80ceef5`: the tracked files, the whole history (111 commits that change files) and the logs of the 79 CI runs since the first audit | No secret found. gitleaks reported 141 lines, all in one run and all with the same value, the false positive above. The real domain name was found nowhere, and the parent domain only in the same e-mail address |

GitHub issue and pull request text was not searched; the maintainer decided that the repository and the CI logs,
which AT-310 names, are enough. NFR-302 also names issues; see Section 6.

## 5. Open before acceptance

| Item | Who | Closes |
|---|---|---|
| Router review: no port forward, UPnP mapping, DMZ or IPv6 rule for the server | Maintainer, at home | AT-309, C-06 (T3-405) |
| Confirm that the photo of 2026-12-16 on the site is invented, or delete it | Maintainer | C-16 for AT-302 |
| Internet disconnect for at least 20 minutes, with the `site` alert email | Maintainer, maintenance window | AT-312 (T3-402) |
| Restart, sign in, start Docker Desktop and nothing else; the site works | Maintainer, maintenance window | AT-311 (T3-403) |

## 6. Requirement coverage

| Requirement | Evidence |
|---|---|
| FR-301 | AT-301 |
| FR-302 | AT-302 |
| FR-303 | AT-303 |
| FR-304 | AT-304 |
| FR-305 | AT-305 |
| FR-306 | AT-306 |
| FR-307 | AT-307 |
| FR-308 | AT-308 |
| FR-309, FR-310 | AT-309 (pending) |
| FR-311 | AT-310 |
| FR-312 | AT-311 (not run) |
| FR-313 | AT-312 (not run), AT-307 |
| FR-314 | AT-313 |
| FR-315 | AT-314 |
| NFR-301 | AT-302, C-16 |
| NFR-302 | AT-310 and Section 4: Git and CI logs. Issues were not searched (maintainer's decision) |
| NFR-303 | AT-310: C-04, C-15 |
| NFR-304 | AT-302: C-01, C-12 |
| NFR-305 | AT-301 |
| NFR-306 | AT-303 |
| NFR-307 | Checked by the Milestone 4 specification |

## 7. Observations

None of these blocks acceptance.

1. **The `site` alert takes about 15 minutes.** `ping.ps1` sends no ping while the site is unhealthy, so the check
   turns down only after its period and grace (5 + 10 minutes) since the last good ping. In the database drill, the
   last good ping was at 13:26:26, `db` stopped at 13:31, the **down** email came at 13:41:44 and the **up** email at
   14:06:44, after a good ping at 14:06. An outage shorter than about 15 minutes sends no email.
2. **The ping task now fails when Healthchecks.io is not reached** (#92, runbook v1.4.1). Before, a lost ping still ended
   with `0x0`. During the database drill every run ended with `0x1`.
3. **The backup drive came back in an error state** when it was plugged into the same port again during the backup
   drive drill; a rear port worked. A backup that fails sends an alert.
4. **A port of another application on the same server was open to the home network.** It was not part of Family
   Memories, and it is now closed (AT-309).

## 8. Change history

| Date | Version | Change |
|---|---|---|
| 2026-12-14 | 0.1.0 | First draft: evidence of 2026-12-13 and 2026-12-14; AT-302, AT-309, AT-310 pending, AT-311 and AT-312 not run (issue #68). |
| 2026-12-20 | 0.2.0 | Checklist and repository audit repeated on `80ceef5`; AT-310 passes; C-13 holds; the port test of AT-309 passes, its router review stays open. AT-311 and AT-312 were not run, by decision of the maintainer (issue #68). |
