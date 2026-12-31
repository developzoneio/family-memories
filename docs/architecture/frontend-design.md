# Family Memories — Frontend Design

> **Document ID:** DES-003  
> **Version:** 1.11.0  
> **Status:** **Approved v1.0.0** — project maintainer, 2026-11-29 (approval stated in session; carried by PR [#36](https://github.com/developzoneio/family-memories/pull/36)). v1.1.0 confirms the Milestone 1 proposals ratified with the SPEC-001 plan (issue #9)  
> **Created:** 2026-11-29  
> **Owner:** Project maintainer  
> **Tracking:** GitHub issue [#4](https://github.com/developzoneio/family-memories/issues/4) (DES-003, DOC-03, GAP-04;
> SPEC-001 OQ-002, styling part)

> **Hosting changed, 2026-12-10:** production runs on the maintainer's home server
> ([ADR-003](../adr/ADR-003-home-server-deployment.md), [plan](../specs/003-home-server-deployment/plan.md)); Azure is
> deferred. Rows that still name Azure are history; media storage is decided by
> [SPEC-005](../specs/005-photo-upload/spec.md).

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
| **Open** | Not decided. Tracked in Section 15, usually with the milestone that must decide it. |

**Precedence.** The mockup was drawn before several later decisions. Where it shows something that an approved
requirement contradicts or has not decided, the approved requirement wins and the difference is listed in Section 11
as **Open**, not silently adopted.

## 2. Sources

| Key | Source | Date | Notes |
|---|---|---|---|
| MK | Two mockup images supplied by the maintainer in the Claude Code session that drafted this document: the **web (desktop) view** with five supporting screens, and the **mobile-browser responsive view** with five screens | 2026-11-29 | Supplied in response to the request for the approved mockup. The maintainer **confirmed in session that they are the mockup approved on 2026-11-10** (OQ-F01, first part). The maintainer approved committing them to this public repository; they are stored in `docs/design/mockups/` with a provenance record in [`ui-ux-reference.md`](../design/ui-ux-reference.md) (DES-005, issue #8). |
| UX | Product Requirements UX-01 … UX-04, QLT-02, QLT-03, QLT-08, USR-04, PRV-05, CAP-01 … CAP-14 | Approved v1.0.0, 2026-11-27 | [Product Requirements baseline](../product/requirements.md). |
| EV | [Product-evidence export](../product/sources/family-memories-product-evidence.md) (PRD-A02, H03, H04, I01 … I08, K08) | 2026-11-27 | Maintainer excerpts: React, responsive mobile web, mockup request and approval, request for technology proposals. |
| BD | [Backend Design](backend-design.md) | Approved v1.0.0, 2026-11-27 | Same-origin `/api` convention (API-01), cookie session direction (AUT-02), health routes (API-02). |
| ADR-001 | [ADR-001 Azure deployment target](../adr/ADR-001-azure-deployment-target.md) | Accepted, 2026-11-27 | Frontend hosted on Azure Static Web Apps. |
| SPEC-001 | [SPEC-001 Project Foundation](../specs/001-project-foundation/spec.md) | Approved v1.2.0 | FR-009 … FR-011, NFR-003, AT-007 … AT-009, §10. |
| PLAN-001 | [SPEC-001 technical plan](../specs/001-project-foundation/plan.md) | Approved v1.0.0, 2026-11-29 (issue #9) | Supports **Confirmed** labels for the decisions the maintainer ratified with the plan, cited as `PLAN-001 (#9)`; other plan content supports **Proposal** labels only. |
| CG | The assistant's technology and library proposal from the ChatGPT conversation *Frontend Design* (2026-11-10), supplied by the maintainer | 2026-11-29 | Quoted in Appendix A. A **proposal**, not a decision by itself; the maintainer accepted a revised version of it (source M). It predates ADR-001 and the Backend Design. |
| M | Maintainer decisions in the Claude Code session that revised this document | 2026-11-29 | Accepted the revised library list with its differences from CG ("đồng ý") and chose to use both ESLint and Prettier ("dùng cả 2"). The list was proposed by the assistant after the analysis in VER. Also confirmed that the two supplied mockup images are the approved mockup ("đúng ảnh mockup là bản tôi duyệt"). Also confirmed the project structure of Section 14, kept `src/frontend/` ("giữ src/frontend") and asked for it to be recorded as Confirmed ("ghi confirmed"). Approved committing the mockup images to the repository ("có"); delegated the color and spacing values to the assistant, to be decided from the mockup ("dựa vào mockup bạn quyết định cho tôi"); delegated the Home/Timeline, "Family" label and tablet questions ("bạn chọn giúp tôi"); deferred the OpenAPI questions ("để quyết định sau"); and agreed that the Section 11 differences are decided in the milestone specifications ("đồng ý"). |
| VER | npm registry metadata and peer-dependency ranges (`npm view`), the React Router upgrade guide, and the ASP.NET Core OpenAPI documentation (both through Context7), all checked on 2026-11-29 | 2026-11-29 | Versions are a snapshot, not a pin. Nothing was installed or built. |
| PX | Pixel samples of the web mockup image (`family-memories-mockup-web.png`, 1536 × 1024) and WCAG 2.x contrast ratios computed from them | 2026-11-29 | Each color is the dominant color of a small box over the item (palette swatches, buttons, backgrounds) or the darkest pixel of a text run. Taken with the maintainer's delegation (source M). |

**Earlier Frontend Design session.** The ChatGPT conversation *Frontend Design* (2026-11-10) held the maintainer's
request for frontend technology and library proposals and the assistant's answer (product-evidence export, PRD-I08,
PRD-K08). The conversation as a whole is not available to the repository, but the maintainer supplied the assistant's
technology proposal on 2026-11-29 (source CG, Appendix A). It was the starting point for Section 4, which the
maintainer then revised and accepted (source M).

## 3. Design drivers

| ID | Driver | Label | Source |
|---|---|---|---|
| FDR-01 | A **React** web application used in desktop and mobile browsers; **no native app**. | Confirmed | UX QLT-02, QLT-03, OUT-01; EV PRD-H03, G01 |
| FDR-02 | **Mobile first:** the mockup marks the mobile size as the priority ("ưu tiên"). | Confirmed | MK (responsive sizes panel) |
| FDR-03 | The UI is in **Vietnamese** at launch, with all text in translation resources. | Confirmed | UX QLT-08 |
| FDR-04 | Content is visible to the family only; the UI must offer no way to share outside it. | Confirmed | UX PRV-05, OUT-07 |
| FDR-05 | Medium scale: up to 50 members, about 10,000 photos a year. Lists such as a 1,204-photo album (shown in the mockup) must not load every image at once. | Confirmed (scale) / Proposal (paging, lazy loading) | UX QLT-01; MK; this document |
| FDR-06 | The frontend is maintained by a very small team, so a small dependency set beats flexibility. | Proposal | This document; follows from QLT-01 |
| FDR-07 | Production serves the built frontend as static files from the home server, on the same origin as `/api`. | Confirmed | ADR-003; BD API-01 |

## 4. Technology stack

Decided by the maintainer in session on 2026-11-29 (source **M**). The maintainer asked for the library list that the
assistant proposed in the earlier *Frontend Design* session (source CG, Appendix A), asked for it to be analyzed and
revised, and then **accepted the revised list** with these differences from CG: **TypeScript 6.0 instead of 7**,
**React Router 8 instead of 7**, **yet-another-react-lightbox instead of PhotoSwipe**, and **no Zustand** in the
baseline. The maintainer also chose to use **both ESLint and Prettier**. The analysis rests on npm registry metadata
and peer-dependency ranges, the React Router upgrade guide and the ASP.NET Core OpenAPI documentation, all checked on
2026-11-29 (VER). Nothing was installed or built, so compatibility means "allowed by the packages' declarations".

Versions are a snapshot; the lockfile pins what is actually used. A row marked **Confirmed (choice)** for a later
milestone fixes the library, not the version: it is installed, and its version fixed, in the specification of the
milestone that needs it (FTC-23).

| ID | Area | Decision | Label | Source |
|---|---|---|---|---|
| FTC-01 | UI library | **React 19.3** (npm latest 19.3.1). | Confirmed | EV PRD-H03; SPEC-001 §2; M; VER |
| FTC-02 | Language | **TypeScript ~6.0.3**, strict. Not 7: npm `latest` is 7.0.2, but typescript-eslint 8.74 supports only `typescript <6.1.0`, so TypeScript 7 would break linting. Revisit when typescript-eslint supports TypeScript 7. | Confirmed | M; VER |
| FTC-03 | Build tool and dev server | **Vite 8** (npm 8.4) with `@vitejs/plugin-react` 6. The dev server proxies `/api` to the local API, so the same paths work locally and in production. | Confirmed | M; VER; BD API-01 |
| FTC-04 | Application type | A **client-side single-page application** built to static files; **no server-side rendering and no Next.js**, because the product is private and needs no SEO. CG also gave simple deployment "cùng ASP.NET Core trên máy chủ tại nhà" (with ASP.NET Core on a home server) as a reason; that reason holds again since ADR-003. | Confirmed | M; ADR-003; CG |
| FTC-05 | Styling | **Tailwind CSS 4** with `@tailwindcss/vite` (npm 4.3). Palette, typography and spacing become Tailwind theme tokens (VIS-04). | Confirmed | M; CG; VER |
| FTC-06 | UI components and icons | **shadcn/ui** (CLI 4.x) and **Lucide React** (1.x). Components are copied into the project and edited toward the mockup's pastel violet, rounded, mobile-first look; only the components a milestone needs are added (Milestone 1: Button and Sheet for the mobile drawer). They cover the mockup's modal (SCR-04), drawer (SCR-11), select and tabs (SCR-06). | Confirmed | M; CG; MK |
| FTC-07 | Routing | **React Router 8** (npm 8.5). It needs React ≥ 19.2.7, Node ≥ 22.22 and Vite 7+, all met; it is ESM-only, and DOM APIs come from `react-router/dom`. A new project has no v7-to-v8 migration cost. The API returns the app for deep links in production (OQ-F13). | Confirmed | M; VER; React Router upgrade guide |
| FTC-08 | Translation | **i18next 27** with **react-i18next 18**; every UI string is a translation resource and Vietnamese is the default locale (QLT-08). Vietnamese has no plural forms, so ICU message syntax is not needed; react-intl is heavier and Lingui adds a compile step. | Confirmed | M; UX QLT-08; VER |
| FTC-09 | Unit and component tests | **Vitest 5**, **jsdom 31** and **Testing Library** (React 16, jest-dom 8, user-event 14). | Confirmed | M; PLAN-001 §2, §8; VER |
| FTC-10 | Browser tests | **Playwright** (npm 1.65) smoke tests at 360 px and 1280 px. | Confirmed | M; SPEC-001 NFR-003, AT-007; PLAN-001 §8 |
| FTC-11 | Quality gate | **ESLint 10** with **typescript-eslint 8** for linting, **Prettier 3** for formatting (`prettier --check` in CI, like `dotnet format --verify-no-changes` on the backend), the TypeScript compiler for type checking, tests and the production build, all in CI and in the local verification script. | Confirmed | M ("dùng cả 2"); SPEC-001 FR-012, FR-013; PLAN-001 §9 |
| FTC-12 | Toolchain pinning | **Node 24**, pinned in a tracked manifest (jsdom, Vitest, React Router 8, Orval and react-i18next all need Node 22 or later; the maintainer's machine runs 24.22.0). Dependencies installed from a lockfile with `npm ci`. CI and the image build use the same Node major. The manifest is `.nvmrc` (major `24`), read by CI through `actions/setup-node`, plus `engines.node` `>=24 <25` in `package.json`; the package manager is npm with `package-lock.json`. | Confirmed | M; PLAN-001 §2, §7; VER; PLAN-001 (#9) |
| FTC-13 | Not adopted | A native or hybrid mobile app; micro frontends; Redux; server-side rendering; **PhotoSwipe** (last released 2024-05-24); **Zustand** for now (FTC-15). | Confirmed | UX OUT-01; M; CG; VER |
| FTC-14 | Server state | **TanStack Query 5** for cached backend data, loading states and paging, from Milestone 3. | Confirmed (choice) | M; CG |
| FTC-15 | Client state | **No global state library** in the baseline. If Milestone 4 shows shared UI state such as an upload queue, Zustand is reconsidered then, together with TanStack Query mutations. | Confirmed | M |
| FTC-16 | HTTP | The browser **Fetch API**, called from the single module of INT-03. | Confirmed | M; CG; STR-11 |
| FTC-17 | API client | **Orval 8** generates a TypeScript client from an OpenAPI document, from Milestone 3. .NET 10 has built-in OpenAPI support (`AddOpenApi()` and `MapOpenApi()`, OpenAPI 3.1 by default), but the Backend Design does not yet adopt it, so the backend side is **Open** (OQ-F14). | Confirmed (choice) / Open (backend prerequisite) | M; VER; ASP.NET Core OpenAPI documentation; OQ-F14 |
| FTC-18 | Forms | **React Hook Form 7** with **Zod 4**, from Milestone 3 (sign-in, invitations). | Confirmed (choice) | M; CG |
| FTC-19 | Upload | **react-dropzone 20** for multi-photo selection and drag and drop (SCR-04, SCR-09), from Milestone 4. | Confirmed (choice) | M; CG; MK |
| FTC-20 | Photo viewer | **yet-another-react-lightbox 3** for zoom, swipe and full screen (SCR-05, SCR-10), from Milestone 5. It replaces PhotoSwipe, which has had no release since 2024-05-24; it is React-native and declares React 19 support. It is the one viewer of the site, also for "Ảnh của tôi". The strip of thumbnails (VIS-16) is a part of our own: the thumbnails plugin of the library takes the number of its pictures from the number of large photos that are loaded ahead. | Confirmed | M; VER; SPEC-007 plan DEC-709; #172 |
| FTC-21 | Long lists | **TanStack Virtual 3** for the timeline from Milestone 5, and for large albums in Milestone 6 (LAY-08). | Confirmed | M; CG; FDR-05; SPEC-007 plan DEC-709 |
| FTC-22 | API mock | **MSW 3** for tests of API-driven components, from Milestone 3. | Confirmed (choice) | M; CG |
| FTC-23 | Adoption timing | Install a library only in the milestone that needs it. Milestone 1 uses FTC-01 … FTC-13 and FTC-24, and not FTC-14 … FTC-22: the shell has almost no state, one read-only request and no forms, upload, photo viewer or long lists. | Confirmed | M; PLAN-001 R-004; SPEC-001 §8 |
| FTC-24 | Fonts | **`@fontsource-variable/inter`** and **`@fontsource-variable/noto-sans`**, self-hosted, with their Vietnamese subsets. No request goes to a third-party font service, which fits the family-privacy goal (FDR-04). **`@fontsource/charm`** (OFL-1.1), weight 700, is for the greeting of the seasonal banner only (VIS-13): its Latin and Vietnamese files, about 26 KB together, which a browser loads only while the banner is shown. | Confirmed | M; VER; #168 |

The maintainer's C# coding standards (Backend Design Section 12) are **not** frontend rules. Formatting and linting are
decided in FTC-11 and the project structure in Section 14; the remaining naming conventions are still **Open** (OQ-F12).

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
| LAY-04 | **Tablet:** the mockup names the size class but shows no tablet screen. The Tablet class uses the **mobile pattern** (top bar, drawer and bottom tab bar) with a wider, centered content column and more grid columns. The sidebar and the right column appear only from 993 px, where three columns fit. | Confirmed | M (delegated: "bạn chọn giúp tôi"); MK |
| LAY-05 | Upload is a modal on desktop and a full page on mobile. The viewer is full screen on both. | Confirmed | MK (SCR-04, SCR-05, SCR-09, SCR-10) |
| LAY-06 | The page never scrolls horizontally at 360 px and 1280 px. | Confirmed | SPEC-001 NFR-003, AT-007 |
| LAY-07 | The 360 px test width falls in the Mobile class and 1280 px in the Desktop class. A 768 px browser check covers the Tablet class (TST-05); it goes one step beyond AT-007 and can be dropped without affecting SPEC-001. | Confirmed | M; MK; SPEC-001 |
| LAY-08 | Large lists load in parts while scrolling, continuing after the last item shown, and their photos load when they come near the screen. The album list is designed in Milestone 6. | Confirmed (Home, timeline) / Proposal (albums) | FDR-05; SPEC-007 plan DEC-704, §7 |

## 7. Navigation and information architecture

| ID | Statement | Label | Source |
|---|---|---|---|
| NAV-01 | Primary sections shown in the mockup: **Trang chủ** (Home), **Ảnh gần đây** (Recent photos), **Album**, **Dòng thời gian** (Timeline), **Thành viên** (Members). | Confirmed | MK |
| NAV-02 | SPEC-001 and the draft plan call the placeholder sections **Timeline, Albums and Family**. They map to *Dòng thời gian*, *Album* and *Thành viên*. The navigation label for "Family" is **"Thành viên"**, as in the mockup; routes use English names (`/timeline`, `/albums`); **Thành viên** is the management page at `/admin` (SPEC-004 plan §6). | Confirmed | SPEC-001 §10; UX-04; MK; M (delegated) |
| NAV-03 | **Trang chủ** (Home) is the family feed: posts, the composer and recent activity. **Dòng thời gian** (Timeline) is a separate page that browses the family's photos by date. This keeps both entries of the mockup. Their content is specified in the milestone that builds them (CAP-03, CAP-04). | Confirmed | MK; M (delegated); UX CAP-03, CAP-04 |
| NAV-04 | The mobile bottom bar holds four sections with the upload action in the middle: **Trang chủ**, **Album**, **+**, **Dòng thời gian** and, at the end, **Thành viên** for the Admin or **Ảnh của tôi** for everyone else. Everything is in the drawer, so the Admin finds "Ảnh của tôi" there. | Confirmed | MK (SCR-11, SCR-12); M; #172 |
| NAV-05 | The upload action is reachable from the home composer ("Thêm ảnh") and, on mobile, from the center "+" tab. "+" goes to Home, also from another page, and puts the focus, always visible, on "Thêm ảnh"; while a post is being sent, on the title of the composer. An unfinished post is kept. For screen readers its name is "Đăng bài mới". | Confirmed | MK; M; #172 |
| NAV-06 | In the Milestone 1 shell the items are **Trang chủ** (the shell itself, enabled) and the three placeholders **Dòng thời gian**, **Album** and **Thành viên** (disabled, labeled). The center "+" tab and the mockup's other items ("Ảnh gần đây", "Đã lưu", "Thùng rác", "Cài đặt") are not rendered (SHL-04). **Since Milestone 3**, **Thành viên** is enabled and shown to the Admin only, and everyone has "Đăng xuất" (SHL-04). **From Milestone 5**, **Dòng thời gian** is enabled for everyone once its page works; **Album** stays a placeholder. The center "+" tab is rendered since issue #172 (NAV-05). | Confirmed | M (delegated); #172; SPEC-001 §10, FR-010; SPEC-004 T4-302, T4-304; SPEC-007 FR-719 |

## 8. Visual language

| ID | Statement | Label | Source |
|---|---|---|---|
| VIS-01 | The mockup's palette ("Bảng màu (gợi ý)", *suggested*) is a deep violet primary, a lighter violet, a pale violet tint, near-white and a peach accent. The surfaces are light; only the photo viewer is dark. | Confirmed (as the mockup's suggestion) / Proposal (as final) | MK |
| VIS-02 | The mockup's typeface suggestion ("Chữ (gợi ý)") is **Inter / Noto Sans**. Noto Sans supplies full Vietnamese diacritics. The fonts are self-hosted through Fontsource (FTC-24). | Confirmed (the fonts and their loading) | MK; M |
| VIS-03 | **Resolved.** The maintainer delegated the color and spacing values to the assistant, to be decided from the mockup ("dựa vào mockup bạn quyết định cho tôi"). The values in VIS-07 … VIS-12 were **sampled from the pixels** of the web mockup image and checked for contrast (source PX), not estimated by eye. The icon set is Lucide (FTC-06) and font loading is decided (FTC-24). | Confirmed | M; PX; UX UX-02 |
| VIS-04 | Colors, radius, fonts and spacing are defined once as **design tokens** in `src/styles/index.css` (Tailwind `@theme`, STR-10), so components never contain a literal value. | Confirmed | M; STR-10 |
| VIS-05 | Visual elements seen in the mockup: rounded cards, a pill-shaped search field and composer, line icons, a hero banner image. | Confirmed | MK |
| VIS-06 | The photographs, faces and names in the mockup (for example "Ba", "Mẹ", "Chị Hai", "Minh") are illustrative. They must not be committed as fixtures, test data or hero images; use neutral placeholders instead. | Proposal | UX PRV-03; SPEC-001 NFR-001 |
| VIS-07 | **Palette.** The five colors of the mockup's palette panel are used as sampled: deep violet `#5e27ce`, lighter violet `#a67af5`, pale violet `#dfd3fd`, near-white `#fdfcfe` and peach `#fee0bf`. Their roles are in the token table below. | Confirmed | M; PX |
| VIS-08 | **Primary buttons use deep violet `#5e27ce`, not the lighter shade the mockup paints on its "Đăng" button.** That button is `#8a59e9`; with near-white text it reaches 4.4:1, below the 4.5:1 that WCAG AA asks of normal text. `#5e27ce` reaches 7.7:1. | Confirmed | M; PX |
| VIS-09 | **Violet text and links use deep violet.** The mockup draws links and the active navigation item in a darker indigo (about `#1501b6` to `#1601cb`, the darkest pixels of that text). One violet keeps the palette at five colors, and it keeps 5.6:1 on the pale violet background of the active item. | Confirmed | M; PX |
| VIS-10 | **Text and neutrals.** The mockup's text renders as black; body text uses a near-black with a slight violet cast, `#1b1730` (16.9:1 on cards). Secondary text `#4f4f69`, borders and dividers `#ddddeb`, soft fields `#f0f0f7` and the app and sidebar background `#fafafd` are sampled. The pale border is for card and divider lines only: the boundary of a form field must reach 3:1 against its background (WCAG 1.4.11), so it has its own token, `--color-input` (added with the first form, Milestone 3). | Confirmed | M; PX; SPEC-004 #76 |
| VIS-11 | **Shape, spacing and touch targets.** Cards use a 1 rem radius, controls (buttons, inputs, selects) 0.75 rem, and the search field, composer, chips and avatars are fully rounded. These values are chosen to match the rounded cards and pill-shaped fields of the mockup, not measured from it. Spacing is Tailwind's default scale (0.25 rem steps) with no custom scale. Base text is 16 px. On the Mobile class every interactive control is at least 44 px high. | Confirmed | M (delegated); MK |
| VIS-12 | **Typeface and theme.** `--font-sans` is Inter Variable, then Noto Sans Variable, then the system font (FTC-24). There is **no dark theme**: surfaces are light, and only the photo viewer is dark (`#1a1f23`, sampled; 16.2:1 for near-white text on it). | Confirmed | M; PX; MK |
| VIS-13 | **Seasonal banner.** From 2027-01-30 to 2027-02-20 (days in Vietnam), Home shows the banner "Đón Tết Đinh Mùi" above the composer, with the page title in it. It appears and disappears by itself when Home renders; there is no setting and no motion. Its picture is an original decorative SVG, hidden from screen readers. With very large text on a phone, the picture and the red background go and the words stay. The primary color does not change. | Confirmed | M; #168 |

| VIS-14 | **Avatars** are the initial of a person on one of eight colors; there are no profile photos. The initial is the first letter of the last word that has a letter, in upper case with its marks ("Chị Hai" gives "H"); a name without a letter gets a neutral person icon. The color comes from the name only, so a renamed person may change color and some people share one: the full name is always next to the avatar, except in the top bar of the Mobile class, where only screen readers get it, and in the composer. Sizes are 2.5 rem (posts, composer, members list) and 2 rem (comments, top bar, account area). Avatars are hidden from screen readers. Where large text on a phone leaves little room, the avatar goes and the name stays. | Confirmed | M; MK; #172 |
| VIS-15 | **Banner of Home.** Home starts with an original decorative SVG (hills at sunset and a family), hidden from screen readers, with the page title, which is the only `h1`, and the sentence "Lưu giữ · Chia sẻ · Cùng xem lại những kỷ niệm gia đình" on it. That sentence is the only place where the words "Chia sẻ" are used (CNF-01). No words touch the family in the picture. With very large text on a phone (a banner narrower than 17 rem), only the title stays. The seasonal banner of VIS-13 takes its place; there are never two. "Đăng" is on the first screen at 360 × 740. | Confirmed | M; MK; #172 |
| VIS-16 | **Thumbnail strip of the photo viewer.** With two photos or more, a row of square pictures of 56 px lies below the photo; the shown one has an outline in `--color-primary-light` and stays in the middle where the row is long enough. A picture leads to its photo. Only the pictures near the visible part of the row are loaded, in the small rendition. For the Tab key the strip is one stop, where the arrow keys change the photo. On a screen lower than 480 px, such as a phone on its side, there is no strip. The background of the viewer is `--color-viewer`. | Confirmed | M; MK; #172 |
| VIS-17 | **Logo.** An original SVG, two parents with a child before them, in `--color-primary-light` and `--color-primary`, stands beside the name of the app. The icon of the browser tab (`public/favicon.svg`) is the same family on a violet square, which is easier to see at 16 px. | Confirmed | M; MK; #172 |

Design tokens (VIS-07 … VIS-17). Contrast ratios use the WCAG 2.x formula.

| Token | Value | Use | Basis |
|---|---|---|---|
| `--color-primary` | `#5e27ce` | Primary buttons, links, active navigation text, focus ring | Sampled (swatch 1); 7.6:1 on the background |
| `--color-primary-foreground` | `#fdfcfe` | Text and icons on primary | Sampled (swatch 4); 7.7:1 on primary |
| `--color-primary-light` | `#a67af5` | Decoration only: progress fills, illustrations, hover tints. Never text (3.0:1 on the background) | Sampled (swatch 2) |
| `--color-accent` | `#dfd3fd` | Active navigation item, soft badges, selected rows | Sampled (swatch 3); primary text is 5.6:1 on it |
| `--color-warm` | `#fee0bf` | Warm highlights such as badges | Sampled (swatch 5); foreground text is 13.7:1 on it |
| `--color-background` | `#fafafd` | App and sidebar background | Sampled (sidebar) |
| `--color-card` | `#fdfcfe` | Cards, dialogs and sheets | Sampled (swatch 4 and a card) |
| `--color-muted` | `#f0f0f7` | Soft field backgrounds (search, composer) | Sampled |
| `--color-muted-foreground` | `#4f4f69` | Secondary text | Sampled; 7.6:1 on the background |
| `--color-border` | `#ddddeb` | Card outlines, dividers, progress tracks | Sampled; decoration only (1.3:1) |
| `--color-input` | `#7f7f9e` | Boundary of form fields | Chosen; 3.8:1 on cards |
| `--color-foreground` | `#1b1730` | Body text and headings | Chosen (the mockup's text renders black); 16.6:1 on the background |
| `--color-destructive` | `#e30908` | Like heart, destructive actions | Sampled (heart icon); 4.8:1 on cards |
| `--color-viewer` | `#1a1f23` | Photo viewer background | Sampled |
| `--color-avatar-violet`, `-peach`, `-rose`, `-green`, `-blue`, `-teal`, `-yellow`, `-orchid` | `#dfd3fd`, `#fee0bf`, `#fbd3de`, `#cdebd6`, `#cfe3fb`, `#c8ecec`, `#f3e2a6`, `#f0d0f5` | Avatars: the background | Chosen (VIS-14) |
| The same names with `-letter` | `#43189c`, `#7a3d00`, `#8a1240`, `#14532d`, `#123f7c`, `#0f4a4d`, `#5c4300`, `#701a80` | Avatars: the letter on that background | Chosen; 6.6:1 or more |
| `--color-hero-sky`, `-dusk`, `-glow`, `-hill-far`, `-hill-near`, `-ground`, `-halo`, `-sun`, `-bird`, `-hair`, `-mother`, `-father`, `-girl`, `-boy`, `-ear`, `-light` | In `src/styles/index.css` | The picture of the banner of Home. Decoration only, never text; the text on it is `--color-foreground` | Chosen (VIS-15) |
| `--color-tet` | `#a3141c` | Seasonal banner: its background, and its greeting when the text is very large | Chosen; 7.5:1 on the background |
| `--color-tet-gold`, `--color-tet-title` | `#ffdc7a`, `#fff8ea` | Seasonal banner: greeting; page title | Chosen; 5.9:1 and 7.4:1 on `--color-tet` |
| `--color-tet-deep`, `-line`, `-sun`, `-halo`, `-ink`, `-pattern`, `-jade`, `-petal`, `-stamen`, `-pistil`, `-cloud`, `-fleece`, `-fleece-shade`, `-horn`, `-horn-shade`, `-ear`, `-branch`, `-leaf` | In `src/styles/index.css` | The picture of the seasonal banner. Decoration only, never text | Chosen |
| `--font-tet` | Charm, then `--font-sans` | The greeting of the seasonal banner only | FTC-24 |
| `--radius-card`, `--radius-control`, `--radius-pill` | `1rem`, `0.75rem`, `9999px` | Cards; controls; pill-shaped fields | Chosen to match the mockup |

A change to any value in this table is a new version of this document.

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
| SHL-02 | The shell reproduces the **structure** of LAY-02 to LAY-04: a sidebar from 993 px, and below that a top bar, a drawer and a bottom tab bar, with the brand name and the items of NAV-06. | Confirmed | M; SPEC-001 §10; MK |
| SHL-03 | The sections Timeline, Albums and Family are **disabled** and visibly labeled *Coming soon* (Vietnamese text in translation resources, for example "Sắp ra mắt"). | Confirmed | SPEC-001 §10, FR-010; PLAN-001 §3; PLAN-001 (#9) |
| SHL-04 | The shell does **not** render search, notifications, composer, upload, post cards, album grid, photo viewer, members list, storage meter, user menu or settings. If any appears, it is disabled and labeled; nothing simulates a successful upload, invitation or membership change. **Since Milestone 3** the shell shows the person's name and a sign-out button (in the drawer on small screens), and the Admin has the members list. **From Milestone 5**, Home has the composer and the post cards, and photos open in the viewer. | Confirmed | SPEC-001 FR-010, AT-008; PLAN-001 (#9); SPEC-004 T4-302, T4-304; SPEC-007 plan §7 |
| SHL-05 | The shell may show API status with a read-only request to `GET /api/health/ready`. A network failure or a 503 leaves the shell visible and shows a short, safe message with no hosts, versions or raw errors. **Since Milestone 3** the shell opens only once the API has said who is signed in: a failure at that moment shows a message and a retry button instead of the shell, and is not taken for being signed out. **From Milestone 5**, Home shows posts and no longer the API status; that message and its retry button stay. | Confirmed | SPEC-001 FR-011, AT-009; BD API-02, API-03; PLAN-001 (#9); SPEC-004 T4-301; SPEC-007 plan §7 |
| SHL-06 | Fixtures contain no family photographs, names, emails or other personal data. | Confirmed | SPEC-001 NFR-001 |
| SHL-07 | The shell applies the design tokens of Section 8 (VIS-04, VIS-07 … VIS-12). It does not render the mockup's photographs (SHL-04, VIS-06): the banners of Home (VIS-13, VIS-15) are pictures drawn for this app. | Confirmed | M; PX; #168; #172 |

## 11. Mockup versus approved requirements

Each row stays **Open** by agreement: on 2026-11-29 the maintainer agreed that these differences are decided in the specification of the milestone that builds the screen ("đồng ý"). None of them affects the Milestone 1 shell (SHL-04).

| ID | The mockup shows | Approved requirement | Question |
|---|---|---|---|
| CNF-01 | A "Chia sẻ" (Share) action on each post. | Content is never shared outside the family; no public or guest links (PRV-05, OUT-07). | **Resolved 2026-12-20:** removed (SPEC-007 FR-719). OQ-F05 |
| CNF-02 | Per-member permission text ("Có thể đăng, tạo album", "Có thể đăng") and a "Quyền truy cập" tab. | Two roles only, Admin and Member; finer roles are not part of the first model (USR-04, USR-06); finer visibility is open (PRV-06). | Show roles only, or add permissions? OQ-F06 |
| CNF-03 | A storage meter (128 GB of 500 GB) and a "Lưu trữ" settings tab. | No quota or budget is decided (OQ-P07); photo storage design is open (OQ-B04). | Is there a quota, and does the UI show usage? OQ-F07 |
| CNF-04 | "Đã lưu" (Saved) and "Thùng rác" (Trash). | Neither is a recorded capability; deletion and retention are open (PRV-07). | In scope, and for which milestone? OQ-F08 |
| CNF-05 | "Ảnh gần đây" (Recent photos) as a section of its own. | Search and filter by date, album or uploader (CAP-14) and the timeline (CAP-04) exist; a recent-photos view is not recorded. | **Resolved 2026-12-20:** no section of its own in M5; Home shows the newest posts (SPEC-007 §7). OQ-F08 |
| CNF-06 | A caption field ("Mô tả (tùy chọn)") and several photos in one post. | A post has an optional caption and 1 to 20 photos (CAP-03). | **Resolved 2026-12-20:** as in the mockup (SPEC-007 FR-701). OQ-F08 |
| CNF-07 | The address `family-memories.local` in the browser frames. | Home self-hosting is replaced by Azure (OUT-02, ADR-001). | Nothing to decide: the address is not carried over. |

CNF-07 is resolved by an approved document and is listed only so that nobody copies the address.

## 12. Integration with the backend

| ID | Statement | Label | Source |
|---|---|---|---|
| INT-01 | Every request uses a **relative path under `/api`** on the same origin as the page. The Vite dev proxy serves it locally; the API serves it in production. No CORS policy and no API base URL setting. | Confirmed | BD API-01, AUT-02 |
| INT-02 | The only Milestone 1 call is the optional health status (SHL-05). | Confirmed | SPEC-001 FR-009 … FR-011; PLAN-001 §3 |
| INT-03 | A single frontend module owns HTTP calls, so that error handling, the cookie session and later CSRF protection are written once. It is `src/api/http-client.ts` (STR-11). | Confirmed | M; BD AUT-02, OQ-B02 |
| INT-04 | API errors arrive as Problem Details. The UI shows a safe, translated message and never prints the response body. | Confirmed (no leak) / Proposal (mechanism) | SPEC-001 FR-011; BD API-05 |
| INT-05 | The browser sends each photo to the API in its own request and reads photos through the API; there is no direct-to-storage upload. The pages are designed in the SPEC-005 plan. | Confirmed | BD MED-02; SPEC-005 (M, 2026-12-14) |

## 13. Testing

| ID | Statement | Label | Source |
|---|---|---|---|
| TST-01 | Playwright runs the shell at **360 px** and **1280 px** and asserts that the shell is visible and the page does not overflow horizontally (AT-007). | Confirmed | SPEC-001 AT-007; FTC-10 |
| TST-02 | Component tests (Vitest and Testing Library) check that placeholder sections are disabled and labeled and that no mutation is simulated (AT-008). | Confirmed | SPEC-001 AT-008; FTC-09 |
| TST-03 | A browser test with the backend stopped checks that the status message is understandable (AT-009), and, since Milestone 3, that the retry button opens the app once the backend is back (SHL-05). | Confirmed | SPEC-001 AT-009; FTC-10; SPEC-004 T4-301 |
| TST-04 | Hard-coded user-visible strings fail the quality gate through a **lint rule** (for example `no-literal-string` from `eslint-plugin-i18next`); if no rule supports ESLint 10, a test makes the same check. The rule is verified when the frontend is created (Slice 4). | Confirmed | UX QLT-08; this document; PLAN-001 (#9) |
| TST-05 | The browser test of TST-01 also runs at **768 px** (Tablet class) and asserts that there is no horizontal overflow and that the mobile navigation pattern is shown (LAY-04). This goes beyond AT-007 and can be dropped without affecting SPEC-001. | Confirmed | M (delegated); LAY-04 |

## 14. Project structure

Decided by the maintainer in session on 2026-11-29 (source **M**), after the assistant reviewed the maintainer's own
folder proposal against PLAN-001 §4, the Backend Design tree and the decisions of Section 4. The maintainer kept
`src/frontend/` as the location, and asked for the structure to be recorded as **Confirmed**.

| ID | Statement | Label | Source |
|---|---|---|---|
| STR-01 | The frontend lives in **`src/frontend/`**, next to `src/backend/`. The structure below is relative to it. Frontend tests live inside it too, so the `tests/frontend/` folder of the draft plan is not used. | Confirmed | M; PLAN-001 §4; BD Section 5 |
| STR-02 | The Milestone 1 structure is the tree below. Folders and files that a later milestone needs are added by that milestone (STR-05). | Confirmed | M |
| STR-03 | **One responsive shell, not two layouts.** `AppShell` renders `Sidebar`, `BottomTabBar` and `MobileDrawer` (a shadcn Sheet) from a single list of navigation items in `nav-items.ts` (translation key, route, disabled state). The parts are shown or hidden by CSS breakpoints; there are no separate desktop and mobile layout components. | Confirmed | M; LAY-02, LAY-03 |
| STR-04 | The mockup's size classes (LAY-01) are Tailwind theme tokens: `--breakpoint-tablet: 36.0625rem` (577 px) and `--breakpoint-desktop: 62.0625rem` (993 px), written in `rem` because Tailwind advises one unit for all breakpoints. The sidebar switches on at the desktop token; the Tablet class uses the mobile pattern (LAY-04). | Confirmed | M; VER (Tailwind documentation); LAY-01, LAY-04 |
| STR-05 | **No empty scaffolding.** A feature folder is created only when the milestone that builds it starts, and each milestone specification decides its own feature list (the Section 11 differences are decided there, and the page contents of NAV-03 are specified with the milestone that builds them, so features are not pre-split). In Milestone 1 the only feature is `api-status`. | Confirmed | M; FTC-23; PLAN-001 R-004 |
| STR-06 | **Inside a feature:** its own `components/`, hooks and tests, and an `index.ts` that is its public interface. A feature does not import another feature's internals. Code shared by several features goes to `components/` or `lib/`. Enforcement is by review; an ESLint rule is added only if the rule is broken. | Confirmed (rule) / Proposal (ESLint enforcement) | M; this document |
| STR-07 | There is **no `stores/` folder and no top-level `hooks/` folder**: no global state library in the baseline (FTC-15), and hooks live with the feature that uses them. | Confirmed | M; FTC-15 |
| STR-08 | **Tests:** unit and component tests sit next to the code (`AppShell.test.tsx`); shared test setup is in `src/test/`; Playwright tests are in `e2e/`. | Confirmed | M; FTC-09, FTC-10 |
| STR-09 | **Translations** are in `src/i18n/`: `index.ts` and `locales/vi/` (QLT-08, FTC-08). | Confirmed | M; UX QLT-08 |
| STR-10 | **Tailwind and fonts** are set up in `src/styles/index.css` (Tailwind import, `@theme` tokens, Fontsource imports). | Confirmed | M; FTC-05, FTC-24 |
| STR-11 | `src/api/http-client.ts` is the **single module** that owns HTTP calls (INT-03). It uses relative `/api` paths on the same origin, so there is **no API base URL setting** and no `VITE_API_URL` (INT-01). | Confirmed | M; INT-01, INT-03 |
| STR-12 | `src/api/generated/` is created in Milestone 3, and only if the API publishes an OpenAPI document (OQ-F14). Whether the generated client is committed or generated in CI is **Open** (OQ-F15). | Confirmed (timing) / Open (commit or generate) | M; FTC-17 |
| STR-13 | Component files use PascalCase (`AppShell.tsx`); other files use kebab-case (`http-client.ts`, `nav-items.ts`). | Confirmed | M's folder sketch; OQ-F12; PLAN-001 (#9) |
| STR-14 | The `@/` alias points to `src/` (set in `tsconfig` and `vite.config.ts`), because shadcn's `components.json` expects it. | Confirmed | M; FTC-06 |
| STR-15 | `public/` holds only neutral assets such as the favicon. No family photograph, and no mockup photograph, is committed there or anywhere as a fixture or hero image (SHL-06, VIS-06). | Confirmed | SPEC-001 NFR-001; M |

```text
src/frontend/
├── index.html
├── package.json, package-lock.json     # Node 24 pinned (FTC-12)
├── vite.config.ts                      # Vite, Vitest, /api proxy
├── tsconfig.json, tsconfig.app.json, tsconfig.node.json
├── eslint.config.js, Prettier config   # FTC-11
├── components.json                     # shadcn/ui
├── playwright.config.ts
├── public/                             # favicon only (STR-15)
├── e2e/                                # Playwright: AT-007, AT-008, AT-009
└── src/
    ├── main.tsx
    ├── app/                            # App.tsx, providers.tsx, router.tsx
    ├── components/
    │   ├── ui/                         # shadcn: button, sheet
    │   └── layout/                     # AppShell, Sidebar, BottomTabBar, MobileDrawer, nav-items.ts
    ├── features/
    │   └── api-status/                 # read-only GET /api/health/ready (SHL-05)
    ├── api/
    │   └── http-client.ts              # the only HTTP module (STR-11)
    ├── i18n/                           # index.ts, locales/vi/
    ├── lib/                            # utils.ts (shadcn `cn`)
    ├── styles/                         # index.css
    └── test/                           # setup.ts (jest-dom)
```

Milestone 3 added `features/session` and `features/people`, the API modules of `src/api/` that use `http-client.ts`, and
the simulated API of the tests. Later milestones add, for example, `features/upload` (Milestone 4) and the albums and
timeline features (Milestones 5 and 6), plus `src/api/generated/` (STR-12). The names are indicative only (STR-05).

## 15. Open questions

| ID | Question | Decide in |
|---|---|---|
| OQ-F01 | **Resolved 2026-11-29:** the two supplied images are the mockup approved on 2026-11-10, and the maintainer approved committing them. They are in `docs/design/mockups/` (DES-005). | — |
| OQ-F02 | **Resolved 2026-11-29:** Tailwind CSS 4 with shadcn/ui and Lucide icons (FTC-05, FTC-06). | — |
| OQ-F03 | **Resolved 2026-11-29:** the revised library list of Section 4 was accepted, with TypeScript 6.0, React Router 8, yet-another-react-lightbox, no Zustand in the baseline, i18next, and ESLint with Prettier. | — |
| OQ-F04 | **Resolved 2026-11-29:** colors, radius, spacing and touch targets are decided in Section 8 (VIS-07 … VIS-12), sampled from the mockup with the maintainer's delegation. | — |
| OQ-F05 | **Resolved 2026-12-20:** removed, because content never leaves the family (SPEC-007). Original question: the "Chia sẻ" action (CNF-01). | — |
| OQ-F06 | **Resolved 2026-12-11:** roles only (SPEC-004 §7). Original question: per-member permissions or roles only (CNF-02). | — |
| OQ-F07 | **Resolved 2026-12-14:** no quota per person; the Admin page shows the space used by photos and the free disk space (SPEC-005 FR-517). Original question: storage quota and usage display (CNF-03). | — |
| OQ-F08 | **Partly resolved 2026-12-20** (SPEC-007): captions, several photos in one post and recent photos (CNF-05, CNF-06). Still open: Saved and Trash (CNF-04), which Milestone 5 does not build. | Specification of the milestone that builds them; agreed 2026-11-29 |
| OQ-F09 | **Resolved 2026-11-29:** Home is the family feed and Timeline a separate page; the navigation label for "Family" is "Thành viên" (NAV-02, NAV-03). | — |
| OQ-F10 | Supported browsers and devices, and the accessibility level, including text size and touch targets for older relatives. | DES-001 OQ-P14 (QLT-09) |
| OQ-F11 | **Resolved 2026-11-29:** the Tablet class uses the mobile pattern and is checked at 768 px (LAY-04, TST-05). | — |
| OQ-F12 | Frontend naming conventions beyond STR-13, and the ESLint rule set. Formatting is decided (Prettier, FTC-11); the C# standards do not apply. | Maintainer, with `tasks.md` |
| OQ-F13 | **Resolved 2026-12-10:** the API returns the app for unknown addresses outside `/api` (SPEC-003 plan §6, #60). Original question: Static Web Apps routing fallback so that deep links load the single-page app. | SPEC-002 |
| OQ-F14 | Does the API publish an OpenAPI document, so that Orval can generate the TypeScript client (FTC-17)? .NET 10 supports it out of the box (`AddOpenApi()`, `MapOpenApi()`), but the approved Backend Design does not adopt it. | Backend Design update or the M3 specification; **deferred by the maintainer** on 2026-11-29 ("để quyết định sau"); **not in Milestone 3** (SPEC-004 plan DEC-405) |
| OQ-F15 | Is the Orval-generated client (`src/api/generated/`) committed, or generated in CI and ignored by Git (STR-12)? | M3 specification; **deferred by the maintainer** on 2026-11-29; **not in Milestone 3** (SPEC-004 plan DEC-405) |

## 16. Superseded and changed decisions

| Before | Now | Source |
|---|---|---|
| Empty placeholder file; "Frontend Design" known only as chat history. | This document. | EV; Section 2 |
| Plan §2: styling is the "existing approved UI/style system". | Tailwind CSS 4 with shadcn/ui and Lucide, decided by the maintainer on 2026-11-29. | PLAN-001 §2; FTC-05, FTC-06; M |
| Mockup address `family-memories.local` (home hosting). | Azure Static Web Apps and App Service. | ADR-001; CNF-07 |
| CG: the SPA is simple to deploy "cùng ASP.NET Core trên máy chủ tại nhà" (home server). | Static files on Azure Static Web Apps; the SPA conclusion holds. | ADR-001; FTC-04 |
| CG: TypeScript (no version). | TypeScript ~6.0.3, because typescript-eslint 8.74 does not support TypeScript 7. | M; VER; FTC-02 |
| CG: React Router 7. | React Router 8. | M; VER; FTC-07 |
| CG: PhotoSwipe. | yet-another-react-lightbox 3 (PhotoSwipe has had no release since 2024-05-24). | M; VER; FTC-20 |
| CG: Zustand for client state. | No global state library in the baseline. | M; FTC-15 |
| CG had no translation library, linter or formatter. | i18next with react-i18next; ESLint with Prettier. | M; FTC-08, FTC-11 |
| Draft plan §4 put frontend tests in `tests/frontend/`; the maintainer's folder sketch had `frontend/` at the root, `DesktopLayout` and `MobileLayout`, `stores/`, a top-level `hooks/` and eight empty feature folders. | `src/frontend/`, one `AppShell`, no `stores/` or top-level `hooks/`, features created per milestone, tests inside `src/frontend/` (Section 14). | M; STR-01 … STR-07 |
| Rule that color values must not be estimated from the mockup image (UX-02). | The maintainer delegated the values; they were sampled from the pixels and contrast-checked (VIS-07 … VIS-12). | M; PX |
| The mockup's primary button color (`#8a59e9`, 4.4:1 with near-white text) and its indigo link text. | Deep violet `#5e27ce` for buttons, links and active items. | VIS-08, VIS-09; PX |
| Tablet behavior, Home versus Timeline and the label for "Family" were open. | The Tablet class uses the mobile pattern; Home is the feed and Timeline a separate page; the label is "Thành viên". | M; LAY-04, NAV-02, NAV-03 |
| Earlier ChatGPT Frontend Design proposals (previously unrecovered). | Recovered as source CG (Appendix A), revised and accepted by the maintainer as Section 4. | Section 2 |

## 17. Change history

| Date | Version | Change |
|---|---|---|
| 2026-11-29 | 0.1.0 | First baseline from the mockup images supplied by the maintainer (web and mobile-browser views), the approved Product Requirements, the Backend Design, ADR-001, SPEC-001 and the draft plan. The earlier ChatGPT Frontend Design session was not recovered, so no technology is marked Confirmed beyond React. Pending maintainer review. |
| 2026-11-29 | 0.2.0 | Added the assistant's technology and library proposal from the earlier Frontend Design session, supplied by the maintainer (source CG, Appendix A), and checked the versions against the npm registry. Section 4 now lists 23 rows. Proposal only; no acceptance yet. |
| 2026-11-29 | 0.3.0 | The maintainer accepted the revised library list (source M): TypeScript ~6.0.3 instead of 7 (typescript-eslint supports only `<6.1.0`), React Router 8 instead of 7, yet-another-react-lightbox instead of PhotoSwipe (no release since 2024-05-24), no Zustand in the baseline, i18next with react-i18next for translation, self-hosted Fontsource fonts, Node 24, and both ESLint and Prettier. Section 4 now has 24 rows, mostly **Confirmed**; libraries for Milestones 3 to 6 are Confirmed as choices and installed by the milestone that needs them (FTC-23). OQ-F02 and OQ-F03 resolved; OQ-F04 and OQ-F12 narrowed; OQ-F14 (OpenAPI for Orval) stays Open. Testing and font rows (TST-01 … TST-03, VIS-02) updated. The document itself is still a draft awaiting approval. |
| 2026-11-29 | 0.3.1 | The maintainer confirmed that the two supplied mockup images are the mockup approved on 2026-11-10 (source M, source MK). This settles the provenance of every row sourced from MK. OQ-F01 narrows to one question: whether the images may be committed to the public repository. |
| 2026-11-29 | 0.4.0 | Added Section 14, Project structure, as **Confirmed** by the maintainer (source M): `src/frontend/`, one responsive `AppShell` instead of separate desktop and mobile layouts, mockup breakpoints as Tailwind tokens, features created per milestone with no empty scaffolding, no `stores/` or top-level `hooks/`, colocated tests plus `e2e/`, `src/i18n/`, and `src/api/http-client.ts` as the single HTTP module (INT-03 and FTC-16 become Confirmed). The maintainer's own folder sketch was reviewed and changed on these points. Open questions renumbered to Section 15; OQ-F12 narrowed and OQ-F15 added. |
| 2026-11-29 | 0.5.0 | The maintainer approved committing the mockup images (now in `docs/design/mockups/`, record in `docs/design/ui-ux-reference.md`), delegated the color and spacing values to the assistant (decided in Section 8 from pixels sampled from the mockup, with contrast ratios), delegated the Home/Timeline, "Family" label and tablet questions, agreed that the Section 11 differences are decided in the milestone specifications, and deferred the OpenAPI questions (OQ-F14, OQ-F15). Added NAV-06, VIS-07 … VIS-12 with a token table, TST-05 and source PX; changed LAY-04, LAY-07, NAV-02, NAV-03, SHL-02, SHL-07, STR-04 and STR-05. OQ-F01, OQ-F04, OQ-F09 and OQ-F11 resolved. No open question blocks the Milestone 1 shell; the document is still a draft awaiting approval. |
| 2026-11-29 | 1.0.0 | Approved by the maintainer ("duyệt tài liệu") after review of draft v0.5.0. No content change from the reviewed draft. Open questions OQ-F05 … OQ-F08, OQ-F10 and OQ-F12 … OQ-F15 move to the specifications named in Section 15. |
| 2026-11-29 | 1.1.0 | Confirmed the Milestone 1 proposals ratified with the SPEC-001 plan (issue #9, source `PLAN-001 (#9)`): FTC-12 (`.nvmrc` and `engines.node`, npm), SHL-03 ("Sắp ra mắt"), SHL-04 (omitted, not rendered), SHL-05 (`/api/health/ready`), STR-13, TST-04 (lint rule instead of a test). STR-06 enforcement and INT-04 mechanism stay Proposal. |
| 2026-12-10 | 1.1.1 | OQ-F13 resolved by the SPEC-002 plan (issue #25). |
| 2026-12-10 | 1.2.0 | ADR-003: FDR-07 names the home server; hosting notice added. |
| 2026-12-10 | 1.3.0 | Rows that named Azure synchronized with the approved SPEC-003 plan (issue #60). |
| 2026-12-11 | 1.3.1 | OQ-F06 resolved by SPEC-004. |
| 2026-12-11 | 1.3.2 | OQ-F14 and OQ-F15: no generated API client in Milestone 3 (SPEC-004 plan). |
| 2026-12-11 | 1.4.0 | Pages of SPEC-004 (issue #76): NAV-02, NAV-06, SHL-04, SHL-05, VIS-10, TST-03, the token `--color-input` and Section 14. |
| 2026-12-14 | 1.4.1 | SPEC-005 approved: OQ-F07 resolved; INT-05 Confirmed; hosting notice updated. |
| 2026-12-20 | 1.4.2 | SPEC-007 approved: CNF-01, CNF-05 and CNF-06 resolved; OQ-F05 resolved, OQ-F08 partly resolved. |
| 2026-12-20 | 1.5.0 | SPEC-007 plan approved: FTC-20, FTC-21 and LAY-08 (Home and timeline) Confirmed; NAV-06, SHL-04 and SHL-05 say what changes from Milestone 5. |
| 2026-12-30 | 1.6.0 | The Tết 2027 banner on Home (issue #168): VIS-13, the font Charm (FTC-24), the `--color-tet…` tokens and `--font-tet`; SHL-07 names it. |
| 2026-12-31 | 1.7.0 | Avatars with colored initials (issue #172): VIS-14 and the `--color-avatar-…` tokens. |
| 2026-12-31 | 1.8.0 | The banner of Home (issue #172): VIS-15 and the `--color-hero-…` tokens; SHL-07 changed. |
| 2026-12-31 | 1.9.0 | The center "+" of the bottom tab bar (issue #172): NAV-04, NAV-05 and NAV-06. |
| 2026-12-31 | 1.10.0 | The thumbnail strip of the photo viewer (issue #172): VIS-16, and FTC-20 names it. |
| 2026-12-31 | 1.11.0 | The logo and the icon of the browser tab (issue #172): VIS-17. |

## Appendix A. Recovered technology proposal (source CG)

Transcribed from the text the maintainer supplied on 2026-11-29. It is the assistant's proposal in the ChatGPT
conversation *Frontend Design* (2026-11-10), kept as a source record: it is **not** the decided stack. The maintainer
accepted a revised version of it, which is Section 4. Wording is unchanged except that the two link labels
("TanStack Query React Docs", "PhotoSwipe") that the copy carried after two sentences are omitted.

**Danh sách thư viện**

| Thành phần | Công nghệ | Mục đích |
|---|---|---|
| Framework | React 19.3 | Xây dựng giao diện |
| Language | TypeScript | Kiểm soát kiểu dữ liệu |
| Build tool | Vite 8 | Development và production build |
| UI Styling | Tailwind CSS 4 | Responsive, theme |
| UI Components | shadcn/ui | Dialog, Form, Button, Sheet |
| Icons | Lucide React | Bộ icon thống nhất |
| Routing | React Router 7 | Điều hướng |
| API State | TanStack Query | Cache, loading, pagination |
| Client State | Zustand | Modal, upload queue, UI state |
| HTTP | Fetch API | Gọi backend REST API |
| API Generation | Orval | Sinh TypeScript client từ OpenAPI |
| Forms | React Hook Form + Zod | Form và validation |
| Upload | react-dropzone | Chọn nhiều ảnh, kéo thả |
| Photo Viewer | PhotoSwipe | Zoom, swipe, fullscreen |
| Long Lists | TanStack Virtual | Tối ưu album và timeline lớn |
| Testing | Vitest + Testing Library + Playwright | Unit, component, E2E |
| API Mock | MSW | Phát triển UI trước backend |

**Các lựa chọn quan trọng**

- Vite thay vì Next.js: Family Memories là ứng dụng riêng tư, không cần SEO cho bài đăng hay album. SPA đơn giản hơn
  khi triển khai cùng ASP.NET Core trên máy chủ tại nhà.
- TanStack Query thay vì Redux: Dữ liệu ảnh, album, bài đăng chủ yếu đến từ backend. TanStack Query hỗ trợ cache và
  đồng bộ lại dữ liệu sau các thao tác cập nhật.
- shadcn/ui thay vì một UI framework đóng gói toàn bộ giao diện: Dễ chỉnh sửa component để đạt thiết kế tím pastel, bo
  góc, mobile-first giống mockup.
- PhotoSwipe: Phù hợp trải nghiệm xem ảnh, phóng to và vuốt ảnh bằng ngón tay; có hỗ trợ responsive images.

Đối với quy mô medium, tôi không đề xuất Micro Frontend, Redux hoặc Server-side Rendering ngay từ đầu vì sẽ tăng độ phức
tạp mà chưa có lợi ích rõ ràng.
