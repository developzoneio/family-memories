# Family Memories — Documentation

This folder holds the Spec-Driven Development (SDD) documents for Family Memories.

> The **[SDD Document Register](SDD-DOCUMENT-REGISTER.md)** is the single source of truth for each document's status,
> version and approval. This page is navigation only and records no status of its own.

## Documents

| Area | Document | Purpose |
|---|---|---|
| Governance | [SDD-DOCUMENT-REGISTER.md](SDD-DOCUMENT-REGISTER.md) | Inventory, status, gates and open gaps for all SDD documents |
| Product | [product/requirements.md](product/requirements.md) | Product requirements and scope baseline |
| Product | [product/sources/family-memories-product-evidence.md](product/sources/family-memories-product-evidence.md) | Evidence export behind the product baseline (source record) |
| Architecture | [architecture/technical-design.md](architecture/technical-design.md) | Technical Design Document and Milestone 1 boundary |
| Architecture | [architecture/backend-design.md](architecture/backend-design.md) | Backend architecture and stack |
| Architecture | [architecture/frontend-design.md](architecture/frontend-design.md) | Frontend architecture and UI/UX constraints |
| Design | [design/ui-ux-reference.md](design/ui-ux-reference.md) | Approved UI/UX mockup reference, provenance and images |
| Decisions | [adr/README.md](adr/README.md) | ADR policy and index: when an ADR is required, naming, lifecycle, template |
| Decisions | [adr/ADR-001-azure-deployment-target.md](adr/ADR-001-azure-deployment-target.md) | Production deployment target: Azure (superseded) |
| Decisions | [adr/ADR-002-windows-native-development.md](adr/ADR-002-windows-native-development.md) | Development environment: native Windows 11 |
| Decisions | [adr/ADR-003-home-server-deployment.md](adr/ADR-003-home-server-deployment.md) | Production deployment target: home server |
| SPEC-003 | [specs/003-home-server-deployment/spec.md](specs/003-home-server-deployment/spec.md) | Home server deployment requirements |
| SPEC-003 | [specs/003-home-server-deployment/plan.md](specs/003-home-server-deployment/plan.md) | Home server technical plan |
| SPEC-003 | [specs/003-home-server-deployment/tasks.md](specs/003-home-server-deployment/tasks.md) | Home server implementation tasks |
| SPEC-005 | [specs/005-photo-upload/spec.md](specs/005-photo-upload/spec.md) | Photo upload and renditions requirements |
| SPEC-005 | [specs/005-photo-upload/plan.md](specs/005-photo-upload/plan.md) | Photo upload technical plan |
| SPEC-005 | [specs/005-photo-upload/tasks.md](specs/005-photo-upload/tasks.md) | Photo upload implementation tasks |
| SPEC-005 | [specs/005-photo-upload/verification.md](specs/005-photo-upload/verification.md) | Photo upload verification report and security review |
| SPEC-006 | [specs/006-google-drive-backup/spec.md](specs/006-google-drive-backup/spec.md) | Backup to Google Drive requirements |
| SPEC-006 | [specs/006-google-drive-backup/plan.md](specs/006-google-drive-backup/plan.md) | Backup to Google Drive technical plan |
| SPEC-006 | [specs/006-google-drive-backup/tasks.md](specs/006-google-drive-backup/tasks.md) | Backup to Google Drive implementation tasks |
| SPEC-007 | [specs/007-photo-posts/spec.md](specs/007-photo-posts/spec.md) | Photo posts and timeline requirements |
| SPEC-007 | [specs/007-photo-posts/plan.md](specs/007-photo-posts/plan.md) | Photo posts and timeline technical plan |
| SPEC-007 | [specs/007-photo-posts/tasks.md](specs/007-photo-posts/tasks.md) | Photo posts and timeline implementation tasks |
| SPEC-007 | [specs/007-photo-posts/verification.md](specs/007-photo-posts/verification.md) | Photo posts and timeline verification report |
| SPEC-004 | [specs/004-family-access/spec.md](specs/004-family-access/spec.md) | Family access requirements |
| SPEC-004 | [specs/004-family-access/plan.md](specs/004-family-access/plan.md) | Family access technical plan |
| SPEC-004 | [specs/004-family-access/tasks.md](specs/004-family-access/tasks.md) | Family access implementation tasks |
| SPEC-004 | [specs/004-family-access/verification.md](specs/004-family-access/verification.md) | Family access verification report and security review |
| SPEC-001 | [specs/001-project-foundation/spec.md](specs/001-project-foundation/spec.md) | Project Foundation behavioral requirements |
| SPEC-001 | [specs/001-project-foundation/plan.md](specs/001-project-foundation/plan.md) | Technical implementation plan (approved v1.0.0) |
| SPEC-001 | [specs/001-project-foundation/tasks.md](specs/001-project-foundation/tasks.md) | Implementation task breakdown (approved v1.0.0) |
| SPEC-001 | [specs/001-project-foundation/checklists/requirements.md](specs/001-project-foundation/checklists/requirements.md) | Specification review checklist |
| SPEC-001 | [specs/001-project-foundation/verification.md](specs/001-project-foundation/verification.md) | Implementation verification report |
| Operations | [operations/home-server-runbook.md](operations/home-server-runbook.md) | Set up, release, restore and audit the home server |
| Operations | [operations/azure-portal-runbook.md](operations/azure-portal-runbook.md) | Create, audit and remove the Azure environment |
| Operations | [operations/release-guide.md](operations/release-guide.md) | Release, migrate, roll back and restore |
| SPEC-002 | [specs/002-azure-deployment/spec.md](specs/002-azure-deployment/spec.md) | Azure deployment requirements |
| SPEC-002 | [specs/002-azure-deployment/plan.md](specs/002-azure-deployment/plan.md) | Azure technical plan |
| SPEC-002 | [specs/002-azure-deployment/tasks.md](specs/002-azure-deployment/tasks.md) | Azure implementation tasks |
| SPEC-002 | [specs/002-azure-deployment/checklists/requirements.md](specs/002-azure-deployment/checklists/requirements.md) | Specification review checklist |

## Conventions

- Each product capability gets its own numbered folder under `docs/specs/` (DR-001).
- The SDD workflow (Specify → Approve → Plan → Tasks → Implement/verify) is described in the
  [root README](../README.md#sdd-workflow).
- Whenever a document is created, renamed, approved or superseded, update the register in the same change.
