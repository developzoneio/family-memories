# Family Memories — UI/UX Mockup Reference

> **Document ID:** DES-005  
> **Version:** 1.0.0  
> **Status:** **Reference record** — the mockup is approved by the maintainer (2026-11-10, in chat); the images were
> identified and committed on 2026-11-29  
> **Created:** 2026-11-29  
> **Owner:** Project maintainer  
> **Tracking:** GitHub issue [#8](https://github.com/developzoneio/family-memories/issues/8) (DES-005, DOC-11, GAP-10,
> first half); Product Requirements OQ-P16

## 1. Purpose

This file records **which images are the approved UI/UX mockup, where they came from, and how they may be used**. It
does not describe the design: the screens, the layout rules and the design tokens are in the
[Frontend Design](../architecture/frontend-design.md) (DES-003).

## 2. Provenance

| Item | Record |
|---|---|
| Source conversation | The ChatGPT conversation *Frontend Design*, 2026-11-10. The conversation itself is not available to this repository. |
| What the maintainer asked for | "create the mock UI/UX for web application" and "create the mock UI/UX for mobile web responsive view (I mean user will open the web app in mobile brower, not create the native app)" (product-evidence export PRD-A02, I01, I02). |
| Approval | "tôi duyệt thiết kế mockup của bạn" — *I approve your mockup design* (PRD-I03, Product Requirements UX-01). |
| Origin of the images | Produced by the ChatGPT assistant in that conversation, in answer to the request above. |
| Supplied to the repository | By the maintainer in a Claude Code session on 2026-11-29, as two PNG files of 1536 × 1024 pixels. |
| Identity confirmed | The maintainer confirmed on 2026-11-29 that these two images are the mockup approved on 2026-11-10 ("đúng ảnh mockup là bản tôi duyệt"). |
| Permission to commit | The maintainer approved committing them to this public repository on 2026-11-29. |

## 3. Files

| File | Shows |
|---|---|
| [`mockups/family-memories-mockup-web.png`](mockups/family-memories-mockup-web.png) | The **web (desktop) view**: home feed, a product summary with a suggested palette and typeface, and four supporting screens (album management, upload, photo viewer, members and access settings). |
| [`mockups/family-memories-mockup-mobile.png`](mockups/family-memories-mockup-mobile.png) | The **mobile-browser responsive view**: home, album, upload, photo viewer and navigation menu, plus the size classes Mobile ≤ 576 px, Tablet 577 – 992 px and Desktop ≥ 993 px. |

## 4. Content review

Reviewed visually on 2026-11-29 against Product Requirements PRV-03 and SPEC-001 NFR-001:

- The people shown are illustrative, and the names are generic placeholders ("Ba", "Mẹ", "Chị Hai", "Minh").
- No email address, phone number, street address, credential or secret appears.
- The browser frames show the address `family-memories.local`. It belongs to the superseded home-hosting plan (ADR-001)
  and is not carried over.
- A visual review cannot prove where a photograph came from. The maintainer approved publication after seeing the
  images.

## 5. How to use these images

1. They are a **reference**, not a specification. Where an image and the Frontend Design disagree, the Frontend Design
   wins. The text inside a generated image can be inexact.
2. The **design token values** (colors, radius, spacing) are decided in Frontend Design Section 8. They were sampled from
   the pixels of the web image and checked for contrast; do not read them off the images by eye.
3. The mockup shows some items that approved requirements contradict or have not decided (Share, per-member
   permissions, storage quota, Saved, Trash, Recent photos). They are listed in Frontend Design Section 11; do not
   build them from the image alone.
4. Do **not** reuse the photographs or names in the images as fixtures, test data, hero images or marketing material
   (Frontend Design VIS-06, STR-15).
5. Do not redraw or regenerate the mockup. If it is revised, add the new images under a new file name, record the
   change here with its date and approval, and keep the old files.

## 6. Change history

| Date | Version | Change |
|---|---|---|
| 2026-11-29 | 1.0.0 | First record: two mockup images supplied by the maintainer, identified as the approved mockup and committed with the maintainer's permission (issue #8, first half). |
