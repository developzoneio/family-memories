# Family Memories — Frontend Design

> **Document ID:** DES-003  
> **Version:** 0.1.0  
> **Status:** **Draft — pending maintainer review and approval**  
> **Created:** 2026-11-29  
> **Owner:** Project maintainer  
> **Tracking:** GitHub issue [#4](https://github.com/developzoneio/family-memories/issues/4) (DES-003, DOC-03, GAP-04;
> SPEC-001 OQ-002, styling part)

## 1. Purpose and how to read this document

This document is the frontend architecture and UI/UX baseline for Family Memories: the technology stack, what the
approved mockup shows, the responsive structure, and the constraints that the Milestone 1 shell (SPEC-001) must
follow. It does **not** design individual features. Screens, components and API calls for authentication, upload,
posts, albums and notifications belong in the specification of the milestone that delivers them (Product Requirements
MS-05).

Every statement carries one label, with the same meaning as in the
[Product Requirements baseline](../product/requirements.md) and the [Backend Design](backend-design.md):

| Label | Meaning |
|---|---|
| **Confirmed** | Backed by a source in Section 2: an explicit maintainer decision, an approved or accepted repository document, or content visible in the mockup the maintainer supplied. |
| **Proposal** | Suggested by this document or by a draft, and not explicitly decided by the maintainer. |
| **Open** | Not decided. Tracked in Section 14, usually with the milestone that must decide it. |

**Precedence.** The mockup was drawn before several later decisions. Where it shows something that an approved
requirement contradicts or has not decided, the approved requirement wins and the difference is listed in Section 11
as **Open**, not silently adopted.

## 2. Sources

| Key | Source | Date | Notes |
|---|---|---|---|
| MK | Two mockup images supplied by the maintainer in the Claude Code session that drafted this document: the **web (desktop) view** with five supporting screens, and the **mobile-browser responsive view** with five screens | 2026-11-29 | Supplied in response to the request for the approved mockup. Whether they are exactly the version approved on 2026-11-10 is **Open** (OQ-F01). Images are not stored in the repository (UX-02, GAP-10). |
| UX | Product Requirements UX-01 … UX-04, QLT-02, QLT-03, QLT-08, USR-04, PRV-05, CAP-01 … CAP-14 | Approved v1.0.0, 2026-11-27 | [Product Requirements baseline](../product/requirements.md). |
| EV | [Product-evidence export](../product/sources/family-memories-product-evidence.md) (PRD-A02, H03, H04, I01 … I08, K08) | 2026-11-27 | Maintainer excerpts: React, responsive mobile web, mockup request and approval, request for technology proposals. |
| BD | [Backend Design](backend-design.md) | Approved v1.0.0, 2026-11-27 | Same-origin `/api` convention (API-01), cookie session direction (AUT-02), health routes (API-02). |
| ADR-001 | [ADR-001 Azure deployment target](../adr/ADR-001-azure-deployment-target.md) | Accepted, 2026-11-27 | Frontend hosted on Azure Static Web Apps. |
| SPEC-001 | [SPEC-001 Project Foundation](../specs/001-project-foundation/spec.md) | Approved v1.2.0 | FR-009 … FR-011, NFR-003, AT-007 … AT-009, §10. |
| PLAN-001 | [SPEC-001 technical plan](../specs/001-project-foundation/plan.md) | Draft v0.1 | Supports **Proposal** labels only. |

**Earlier Frontend Design session.** The ChatGPT conversation *Frontend Design* (2026-11-10) could not be recovered
(product-evidence export, PRD-I08, PRD-K08). It held the maintainer's request for frontend technology and library
proposals and the assistant's answer. The answer is **not** available, so no technology or library listed here is
carried over from it, and none counts as Confirmed unless Section 4 says so.

## 3. Design drivers

| ID | Driver | Label | Source |
|---|---|---|---|
| FDR-01 | A **React** web application used in desktop and mobile browsers; **no native app**. | Confirmed | UX QLT-02, QLT-03, OUT-01; EV PRD-H03, G01 |
| FDR-02 | **Mobile first:** the mockup marks the mobile size as the priority ("ưu tiên"). | Confirmed | MK (responsive sizes panel) |
| FDR-03 | The UI is in **Vietnamese** at launch, with all text in translation resources. | Confirmed | UX QLT-08 |
| FDR-04 | Content is visible to the family only; the UI must offer no way to share outside it. | Confirmed | UX PRV-05, OUT-07 |
| FDR-05 | Medium scale: up to 50 members, about 10,000 photos a year. Lists such as a 1,204-photo album (shown in the mockup) must not load every image at once. | Confirmed (scale) / Proposal (paging, lazy loading) | UX QLT-01; MK; this document |
| FDR-06 | The frontend is maintained by a very small team, so a small dependency set beats flexibility. | Proposal | This document; follows from QLT-01 |
| FDR-07 | Production serves the built frontend as static files from Azure Static Web Apps, which forwards only `/api/*` to the API. | Confirmed | ADR-001; BD API-01 |

## 4. Technology stack

| ID | Area | Decision | Label | Source |
|---|---|---|---|---|
| FTC-01 | UI library | **React**. | Confirmed | EV PRD-H03 ("Frontend: react"); SPEC-001 §2 |
| FTC-02 | Language | **TypeScript** with strict type checking. | Proposal | PLAN-001 §2; EV PRD-H03 (no TypeScript decision verified) |
| FTC-03 | Build tool and dev server | **Vite**. The dev server proxies `/api` to the local API, so the same paths work locally and in Azure. | Proposal (Vite) / Confirmed (the `/api` same-origin rule) | PLAN-001 §2, §3; BD API-01 |
| FTC-04 | Application type | A **client-side single-page application**, built to static files. No server-side rendering. | Confirmed (static hosting) / Proposal (single-page, no SSR) | ADR-001; this document |
| FTC-05 | Styling and UI system | **Not decided.** The draft plan's "existing approved UI/style system" does not name one, and the earlier proposal is unrecovered. See OQ-F02. Requirements for the choice in FTC-06. | Open | PLAN-001 §2; OQ-F02 |
| FTC-06 | Requirements for the styling choice | Palette and typography as design tokens (Section 8); accessible dialog, menu, select, tabs and drawer components (they appear in the mockup); usable at 360 px; no runtime dependency that blocks the static build. | Proposal | MK; this document |
| FTC-07 | Routing | A client-side router with one route per navigation section. Library chosen when the Milestone 1 tasks are planned. Azure Static Web Apps needs a fallback rule so that deep links load the app (SPEC-002). | Proposal | This document; OQ-F13 |
| FTC-08 | Translation | All UI text lives in translation resources, with Vietnamese as the default locale. The library is **Open**. | Confirmed (resources, Vietnamese) / Open (library) | UX QLT-08; OQ-F03 |
| FTC-09 | Unit and component tests | **Vitest** and **React Testing Library**. | Proposal | PLAN-001 §2, §8 |
| FTC-10 | Browser tests | **Playwright** smoke tests at 360 px and 1280 px. | Proposal (tool) / Confirmed (the two widths) | PLAN-001 §2, §8; SPEC-001 NFR-003, AT-007 |
| FTC-11 | Quality gate | Lint, type check, tests and build run in CI and in the local verification script. Tool choice (for example ESLint) is chosen with the tasks. | Confirmed (gate) / Proposal (tools) | SPEC-001 FR-012, FR-013; PLAN-001 §9 |
| FTC-12 | Toolchain pinning | Node LTS version pinned in a tracked manifest; dependencies from a lockfile installed with `npm ci`. | Proposal | PLAN-001 §2 (version policy), §7 |
| FTC-13 | Not adopted | A native or hybrid mobile app (Confirmed), server-side rendering, a global state library in Milestone 1 (Proposal: the shell has almost no state). | Confirmed / Proposal | UX OUT-01; this document |

The maintainer's C# coding standards (Backend Design Section 12) are **not** frontend rules. Frontend code
conventions are **Open** (OQ-F12).

## 5. What the mockup shows

The mockup is in Vietnamese. Quoted strings are the visible labels, which become translation resources (FTC-08).
Everything in this section is **Confirmed** as mockup content (MK); whether each item is in scope is decided by
Section 11, not by its presence here.

### 5.1 Desktop view

| ID | Area | What is shown |
|---|---|---|
| SCR-01 | Application shell | Left sidebar with the logo ("Family Memories", "Kho ký ức gia đình") and the items "Trang chủ" (active), "Ảnh gần đây", "Album", "Dòng thời gian", "Thành viên"; a second group "Đã lưu" and "Thùng rác"; a storage meter at the bottom ("Dung lượng", 128 GB / 500 GB). A top bar with a search field ("Tìm ảnh, album, hoặc kỷ niệm..."), a notification bell with an unread dot, and a user menu ("Ba"). |
| SCR-02 | Home (feed) | A hero banner ("Lưu giữ · Chia sẻ · Cùng xem lại những kỷ niệm gia đình"); a composer ("Chia sẻ khoảnh khắc hôm nay với gia đình..." with "Thêm ảnh", "Thêm vào album", "Đăng"); post cards with author, time, text, a photo grid, a like count, "Bình luận (4)" and "Chia sẻ". A right column with "Album của gia đình" (four album cards with photo counts, "Xem tất cả") and "Hoạt động gần đây" (activity list). |
| SCR-03 | Album management | "Album" title, a "Tạo album" button and a grid of album cards with name and photo count. |
| SCR-04 | Upload | A modal "Tải ảnh lên": drag-and-drop area, "Chọn ảnh từ máy tính", optional album select ("Thêm vào album (tùy chọn)"), "Hủy" and "Tải lên". |
| SCR-05 | Photo viewer | A dark full-screen viewer: position counter (12 / 342), download, like, info, more, close, previous and next arrows, a thumbnail strip. |
| SCR-06 | Members and access | "Cài đặt gia đình" with tabs "Thông tin chung", "Thành viên", "Quyền truy cập", "Lưu trữ"; "Thành viên (4)" list with "Mời thành viên"; per-member role and permission text. |

### 5.2 Mobile-browser view

| ID | Screen | What is shown |
|---|---|---|
| SCR-07 | Home ("Trang chủ (Dòng thời gian)") | Top bar with a menu button, the logo, the bell and the avatar; the hero banner, the composer ("Ảnh", "Album", "Đăng") and post cards. |
| SCR-08 | Album | "Album" title, "Tạo album" button, a two-column album grid with an overflow menu per card. |
| SCR-09 | Upload ("Tải ảnh lên") | Full-screen page with a back arrow, a drop area ("Chọn ảnh từ máy", "đã chọn 3 ảnh"), thumbnails with remove buttons, "Thêm vào album (tùy chọn)", "Mô tả (tùy chọn)" and a "Tải lên" button. |
| SCR-10 | Photo viewer ("Xem ảnh") | Dark viewer with counter, download, info, close, arrows and a thumbnail strip. |
| SCR-11 | Navigation menu | A drawer with "Trang chủ", "Ảnh gần đây", "Album", "Dòng thời gian", "Thành viên", "Đã lưu", "Thùng rác", the storage meter, "Cài đặt" and "Đăng xuất". |
| SCR-12 | Bottom tab bar | Five tabs: "Trang chủ", "Album", a centered "+" action (upload), "Thời gian", "Thành viên". |

## 6. Layout and responsive behavior

| ID | Statement | Label | Source |
|---|---|---|---|
| LAY-01 | Three size classes: **Mobile ≤ 576 px (priority)**, **Tablet 577 – 992 px**, **Desktop ≥ 993 px**. | Confirmed | MK (responsive sizes panel) |
| LAY-02 | **Desktop:** persistent left sidebar, top bar with search, notifications and user menu, a main column and a right column of albums and recent activity. | Confirmed | MK (SCR-01, SCR-02) |
| LAY-03 | **Mobile:** a top bar with a menu button opening a drawer, and a **bottom tab bar** with a center upload action; the right column collapses out of the home screen. | Confirmed | MK (SCR-07, SCR-11, SCR-12) |
| LAY-04 | **Tablet:** the mockup names the size class but shows no tablet screen. Behavior is **Open** (OQ-F11). | Open | MK; OQ-F11 |
| LAY-05 | Upload is a modal on desktop and a full page on mobile. The viewer is full screen on both. | Confirmed | MK (SCR-04, SCR-05, SCR-09, SCR-10) |
| LAY-06 | The page never scrolls horizontally at 360 px and 1280 px. | Confirmed | SPEC-001 NFR-003, AT-007 |
| LAY-07 | The 360 px test width falls in the Mobile class and 1280 px in the Desktop class; the Tablet class is not covered by SPEC-001 tests. | Confirmed (classes) / Open (tablet testing) | MK; SPEC-001; OQ-F11 |
| LAY-08 | Large lists (an album of 1,204 photos) use paging or lazy-loaded thumbnails. | Proposal | FDR-05 |

## 7. Navigation and information architecture

| ID | Statement | Label | Source |
|---|---|---|---|
| NAV-01 | Primary sections shown in the mockup: **Trang chủ** (Home), **Ảnh gần đây** (Recent photos), **Album**, **Dòng thời gian** (Timeline), **Thành viên** (Members). | Confirmed | MK |
| NAV-02 | SPEC-001 and the draft plan call the placeholder sections **Timeline, Albums and Family**. They map to *Dòng thời gian*, *Album* and *Thành viên*; the Vietnamese label for "Family" is **Open**. | Confirmed (mapping from MK) / Open (label) | SPEC-001 §10; UX-04; MK; OQ-F09 |
| NAV-03 | Whether "Trang chủ" and "Dòng thời gian" are one page or two. The mobile screen is captioned "Trang chủ (Dòng thời gian)", yet both are separate navigation entries. | Open | MK; OQ-F09 |
| NAV-04 | The mobile bottom bar holds the four most-used sections plus the upload action; everything else is in the drawer. | Confirmed | MK (SCR-11, SCR-12) |
| NAV-05 | The upload action is reachable from the home composer ("Thêm ảnh") and, on mobile, from the center "+" tab. | Confirmed | MK |

## 8. Visual language

| ID | Statement | Label | Source |
|---|---|---|---|
| VIS-01 | The mockup's palette ("Bảng màu (gợi ý)", *suggested*) is a deep violet primary, a lighter violet, a pale violet tint, near-white and a peach accent. The surfaces are light; only the photo viewer is dark. | Confirmed (as the mockup's suggestion) / Proposal (as final) | MK |
| VIS-02 | The mockup's typeface suggestion ("Chữ (gợi ý)") is **Inter / Noto Sans**. Noto Sans supplies full Vietnamese diacritics. | Confirmed (as the mockup's suggestion) / Proposal (as final) | MK |
| VIS-03 | Exact color values, font loading (self-hosted or from a CDN), the icon set and spacing scale are not given by the mockup. They must come from the maintainer or a design file and **must not be estimated from the image**. | Open | UX UX-02; OQ-F04 |
| VIS-04 | Colors, fonts and spacing are defined once as **design tokens** (for example CSS variables) so the values can be filled in without touching components. | Proposal | This document |
| VIS-05 | Visual elements seen in the mockup: rounded cards, a pill-shaped search field and composer, line icons, a hero banner image. | Confirmed | MK |
| VIS-06 | The photographs, faces and names in the mockup (for example "Ba", "Mẹ", "Chị Hai", "Minh") are illustrative. They must not be committed as fixtures, test data or hero images; use neutral placeholders instead. | Proposal | UX PRV-03; SPEC-001 NFR-001 |

## 9. Language and localization

| ID | Statement | Label | Source |
|---|---|---|---|
| LOC-01 | Vietnamese is the default and only launch locale; every user-visible string is a translation resource, never a literal in a component. | Confirmed | UX QLT-08 |
| LOC-02 | Dates, times and numbers are formatted with the locale (for example "Hôm qua lúc 20:14", "1.204 ảnh" with a dot as thousands separator). | Proposal | MK; this document |
| LOC-03 | Layouts must tolerate longer text in a later locale, so no label may rely on a fixed width. | Proposal | This document |

## 10. Milestone 1 shell (SPEC-001)

SPEC-001 asks for a minimal shell, not the screens in Section 5. This section fixes what Milestone 1 builds.

| ID | Statement | Label | Source |
|---|---|---|---|
| SHL-01 | The shell renders at 360 px and 1280 px with readable navigation and **no horizontal overflow**. | Confirmed | SPEC-001 FR-009, NFR-003, AT-007 |
| SHL-02 | The shell reproduces the **structure** of LAY-02 and LAY-03 (sidebar on desktop, top bar and bottom tab bar on mobile) with the brand name and the three placeholder sections. | Proposal | SPEC-001 §10; MK |
| SHL-03 | The sections Timeline, Albums and Family are **disabled** and visibly labeled *Coming soon* (Vietnamese text in translation resources, for example "Sắp ra mắt"). | Confirmed (placeholders, no claim of implementation) / Proposal (wording) | SPEC-001 §10, FR-010; PLAN-001 §3 |
| SHL-04 | The shell does **not** render search, notifications, composer, upload, post cards, album grid, photo viewer, members list, storage meter, user menu or settings. If any appears, it is disabled and labeled; nothing simulates a successful upload, invitation or membership change. | Confirmed (no simulation) / Proposal (omit) | SPEC-001 FR-010, AT-008 |
| SHL-05 | The shell may show API status with a read-only request to `GET /api/health/ready`. A network failure or a 503 leaves the shell visible and shows a short, safe message with no hosts, versions or raw errors. | Confirmed (behavior) / Proposal (endpoint choice) | SPEC-001 FR-011, AT-009; BD API-02, API-03 |
| SHL-06 | Fixtures contain no family photographs, names, emails or other personal data. | Confirmed | SPEC-001 NFR-001 |
| SHL-07 | The shell applies the design tokens of VIS-04. Until VIS-03 is answered the token values are neutral placeholders; Milestone 1 does not claim visual fidelity to the mockup. | Proposal | OQ-F04 |

## 11. Mockup versus approved requirements

Each row is **Open**: the maintainer decides before the milestone that builds the screen is specified.

| ID | The mockup shows | Approved requirement | Question |
|---|---|---|---|
| CNF-01 | A "Chia sẻ" (Share) action on each post. | Content is never shared outside the family; no public or guest links (PRV-05, OUT-07). | Remove it, or define it as an in-family action only (for example copying a link that works for signed-in members)? OQ-F05 |
| CNF-02 | Per-member permission text ("Có thể đăng, tạo album", "Có thể đăng") and a "Quyền truy cập" tab. | Two roles only, Admin and Member; finer roles are not part of the first model (USR-04, USR-06); finer visibility is open (PRV-06). | Show roles only, or add permissions? OQ-F06 |
| CNF-03 | A storage meter (128 GB of 500 GB) and a "Lưu trữ" settings tab. | No quota or budget is decided (OQ-P07); photo storage design is open (OQ-B04). | Is there a quota, and does the UI show usage? OQ-F07 |
| CNF-04 | "Đã lưu" (Saved) and "Thùng rác" (Trash). | Neither is a recorded capability; deletion and retention are open (PRV-07). | In scope, and for which milestone? OQ-F08 |
| CNF-05 | "Ảnh gần đây" (Recent photos) as a section of its own. | Search and filter by date, album or uploader (CAP-14) and the timeline (CAP-04) exist; a recent-photos view is not recorded. | A separate view, or a filter of the timeline? OQ-F08 |
| CNF-06 | A caption field ("Mô tả (tùy chọn)") and several photos in one post. | Whether a post has a caption or holds several photos is open (CAP-03). | Resolved in the M5 specification. OQ-F08 |
| CNF-07 | The address `family-memories.local` in the browser frames. | Home self-hosting is replaced by Azure (OUT-02, ADR-001). | Nothing to decide: the address is not carried over. |

CNF-07 is resolved by an approved document and is listed only so that nobody copies the address.

## 12. Integration with the backend

| ID | Statement | Label | Source |
|---|---|---|---|
| INT-01 | Every request uses a **relative path under `/api`** on the same origin as the page. The Vite dev proxy serves it locally; Static Web Apps serves it in Azure. No CORS policy and no API base URL setting. | Confirmed | BD API-01, AUT-02 |
| INT-02 | The only Milestone 1 call is the optional health status (SHL-05). | Confirmed | SPEC-001 FR-009 … FR-011; PLAN-001 §3 |
| INT-03 | A single frontend module owns HTTP calls, so that error handling, the cookie session and later CSRF protection are written once. | Proposal | BD AUT-02, OQ-B02; this document |
| INT-04 | API errors arrive as Problem Details. The UI shows a safe, translated message and never prints the response body. | Confirmed (no leak) / Proposal (mechanism) | SPEC-001 FR-011; BD API-05 |
| INT-05 | Photo upload and display (direct-to-storage upload, how the browser reads photos) is not designed here. | Open | BD OQ-B04 (M4 specification) |

## 13. Testing

| ID | Statement | Label | Source |
|---|---|---|---|
| TST-01 | Playwright runs the shell at **360 px** and **1280 px** and asserts that the shell is visible and the page does not overflow horizontally (AT-007). | Confirmed (widths and assertion) / Proposal (tool) | SPEC-001 AT-007; PLAN-001 §8 |
| TST-02 | Component tests check that placeholder sections are disabled and labeled and that no mutation is simulated (AT-008). | Confirmed (behavior) / Proposal (tools) | SPEC-001 AT-008 |
| TST-03 | A browser test with the backend stopped checks that the shell stays visible and the status message is understandable (AT-009). | Confirmed (behavior) / Proposal (tools) | SPEC-001 AT-009 |
| TST-04 | A test fails when a user-visible string is hard-coded instead of coming from translation resources. | Proposal | UX QLT-08; this document |

## 14. Open questions

| ID | Question | Decide in |
|---|---|---|
| OQ-F01 | Are the two supplied images exactly the mockup approved on 2026-11-10, and may they be committed to the repository (for example under `docs/design/`)? | Maintainer; GAP-10, DES-005, OQ-P16 |
| OQ-F02 | Which styling and UI system is used (FTC-05)? | Maintainer, before `plan.md` approval |
| OQ-F03 | Confirm or replace TypeScript, Vite, Vitest, React Testing Library and Playwright, and choose the translation and routing libraries. | Maintainer, before `plan.md` approval |
| OQ-F04 | Exact palette values, font loading, icon set and spacing scale (VIS-03). | Maintainer or design file |
| OQ-F05 | The "Chia sẻ" action (CNF-01). | Posts specification (M5) |
| OQ-F06 | Per-member permissions or roles only (CNF-02). | Authentication and family specification (M3) |
| OQ-F07 | Storage quota and usage display (CNF-03). | Media specification (M4); DES-001 OQ-P07 |
| OQ-F08 | Saved, Trash, Recent photos, captions and multi-photo posts (CNF-04 … CNF-06). | Specification of the milestone that builds them |
| OQ-F09 | Home and Timeline as one page or two; the Vietnamese label for "Family" (NAV-02, NAV-03). | Maintainer, before the shell is built |
| OQ-F10 | Supported browsers and devices, and the accessibility level, including text size and touch targets for older relatives. | DES-001 OQ-P14 (QLT-09) |
| OQ-F11 | Tablet layout (577 – 992 px) and whether it is tested. | Maintainer, before the shell is built |
| OQ-F12 | Frontend code conventions (formatting, lint rules, naming); the C# standards do not apply. | Maintainer, with `tasks.md` |
| OQ-F13 | Static Web Apps routing fallback so that deep links load the single-page app. | SPEC-002 |

## 15. Superseded and changed decisions

| Before | Now | Source |
|---|---|---|
| Empty placeholder file; "Frontend Design" known only as chat history. | This document. | EV; Section 2 |
| Plan §2: styling is the "existing approved UI/style system". | No such system is recorded: **Open** (OQ-F02). | PLAN-001 §2; FTC-05 |
| Mockup address `family-memories.local` (home hosting). | Azure Static Web Apps and App Service. | ADR-001; CNF-07 |
| Earlier ChatGPT Frontend Design proposals (unrecovered). | Section 4, labeled Proposal or Open. | Section 2 |

## 16. Change history

| Date | Version | Change |
|---|---|---|
| 2026-11-29 | 0.1.0 | First baseline from the mockup images supplied by the maintainer (web and mobile-browser views), the approved Product Requirements, the Backend Design, ADR-001, SPEC-001 and the draft plan. The earlier ChatGPT Frontend Design session was not recovered, so no technology is marked Confirmed beyond React. Pending maintainer review. |
