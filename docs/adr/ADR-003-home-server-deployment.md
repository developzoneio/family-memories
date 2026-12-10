# ADR-003 — Production deployment target: the maintainer's home server (defers Azure)

> **Status:** Accepted — project maintainer, 2026-12-10 (decision stated in session)  
> **Date:** 2026-12-10  
> **Deciders:** Project maintainer  
> **Supersedes:** [ADR-001](ADR-001-azure-deployment-target.md) (Azure deployment target)  
> **Affects:** SPEC-001 (§2, FR-014, AT-011), SPEC-002 (deferred), SPEC-003 (new), Product Requirements, Backend,
> Frontend and Technical Design

## Context

ADR-001 made Microsoft Azure the production target. SPEC-002 was specified, planned and prepared, but no Azure resource
was created. Triggers ADR-T1, ADR-T2 and ADR-T3 apply.

**Reason given by the maintainer:** Azure is too complex.

## Decision

1. **The production target is the maintainer's home server:** a separate computer that runs Windows 11. The application
   runs there in **Docker**.
2. **The family reaches it through Cloudflare Tunnel**, at `<custom-domain>`. No router port is opened.
3. **Backups go to an external drive** for now. A cloud backup is added later.
4. **Azure is deferred, not rejected.** SPEC-002 and its documents stay as the starting point. Returning to Azure needs a
   new ADR.
5. Deployment is specified in [SPEC-003](../specs/003-home-server-deployment/spec.md). Details are decided in its
   plan.

## Consequences

**Positive**

- Far fewer services, accounts and settings to learn and operate.
- No monthly Azure bill, and the originals stay on a machine the family owns.
- The frontend and API stay on one origin, so the `/api` routes and health contract are unchanged.

**Negative / risks**

- **The maintainer now operates everything:** Windows updates, disk health, backups and restarts after a power cut.
- **Availability depends on the home** power and internet connection.
- **Backups stay in the house.** An external drive does not survive fire or theft, so a copy outside the house is needed
  before real family photos are stored (Milestone 4).
- **Cloudflare sees the traffic,** because it ends the HTTPS connection before passing it to the tunnel.
- **Upload limit:** Cloudflare's Free and Pro plans accept at most 100 MB per request. The 25 MB photo limit (CAP-01) fits.
- **Still reachable from the internet.** The rule that no real family data is stored before authentication (PRV-02,
  SEC-01) stays in force.

**Options not chosen:** Azure (ADR-001); Tailscale, which needs an app on every family device; home network only, which
does not work away from home; opening a router port, which exposes the home address.

## Follow-up

- SPEC-003 *Home Server Deployment*: approved v1.0.0.
- Design rows that name Azure are replaced when the SPEC-003 plan is approved; until then each design carries a notice.
- The Azure deployment workflow (`.github/workflows/deploy.yml`) cannot deploy without an Azure environment. The SPEC-003
  plan decides what happens to it.

## References

- Cloudflare request size limits: https://developers.cloudflare.com/workers/platform/limits/#request-limits
- Azure preparation: issues #21 to #27 and #56
