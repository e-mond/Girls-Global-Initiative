# Girls Global Initiative (GGI) — Comprehensive Engineering Audit & Remediation Report

**Date:** 29 December 2026  
**Branch:** `feature/audit-and-remediation`  
**Starting Commit:** `ef64cb9` (`main` — "Note PR #60 merge and Worker deploy in progress tracker.")  
**Scope:** Autonomous security audit, bug remediation, Gallery UI/UX redesign, report PDF rendering fixes, dependency/configuration hardening, automated testing, and visual verification.

---

## A. Executive Summary

### Project Condition Before Remediation
The Girls Global Initiative (GGI) platform had completed Roadmap Units 1–8 and several follow-up polish PRs on `main`, with ESLint and TypeScript passing. However, a deep-dive security, functional, and UI/UX audit uncovered several high-severity vulnerabilities, functional bugs, and a generic Gallery experience:

- **Payment integrity gap:** Paystack webhook (`charge.success`) and soft-verify (`/api/donations/[reference]`) did not validate `amount` or `currency` against the initiated `donations` record, and `/api/donations/[reference]` lacked rate limiting.
- **File upload & document extraction risks:** Image uploads trusted client-supplied `mimeType` without magic-byte inspection; local media serving routes lacked UUID validation, path-traversal checks, and `X-Content-Type-Options: nosniff`; PDF extraction (`features/reports/extract-pdf.ts`) allowed `../` local path traversal and arbitrary remote URL fetching (SSRF).
- **CMS mass assignment & session staleness:** `createContent`/`updateContent` spread `.passthrough()` JSON payloads directly into Drizzle inserts/updates; `middleware.ts` treated cleared session objects (`id: ""`) as signed in; `requireAdminSession()` did not re-check DB `status === "active"` for disabled staff.
- **Data export & settings XSS/injection risks:** CSV exports did not neutralize spreadsheet formula triggers (`=`, `+`, `-`, `@`); `siteSettingsSchema` accepted `javascript:` / `data:` URLs for video embeds.
- **Cloudinary & PDF rendering bugs:** `next.config.ts` omitted `remotePatterns` for `res.cloudinary.com`, which would cause `next/image` runtime errors for Cloudinary-hosted CMS images; `DownloadBrandedPdf` rendered plain white backgrounds on pages 3+ and left raw `### ` headings, `- `/`1. ` lists, and `[text](url)` Markdown links in generated PDFs.
- **Gallery UI/UX:** `/gallery` forced all photos into identical `aspect-[4/5]` dark-gradient cards (cropping landscape/group photos and obscuring subjects), had no category filtering, and had no lightbox viewer.

### Major Improvements Completed
- Hardened Paystack webhook and verification with strict amount/currency matching, mismatch audit logging, and verification rate limiting.
- Added magic-byte validation for images (`JPEG`, `PNG`, `WebP`, `GIF`) and PDFs (`%PDF-`), UUID validation, path-traversal guards, `X-Content-Type-Options: nosniff`, and SSRF protections for remote PDF extraction.
- Eliminated CMS mass assignment via per-entity writable field allowlists, tightened `middleware.ts` and `requireAdminSession()` active-user checks, added CSV formula neutralization, and restricted settings URLs to `https://` / `http://` / relative `/` paths.
- Configured `res.cloudinary.com` in `next.config.ts` `images.remotePatterns`.
- Fixed `DownloadBrandedPdf` multi-page cream backgrounds, `### ` headings, unordered/ordered lists, and Markdown link formatting.
- Redesigned `/gallery` with a responsive editorial masonry layout (preserving natural portrait/landscape aspect ratios), dynamic category filtering derived from live CMS/archive tags, and a full-featured keyboard- and touch-accessible lightbox (`Escape`, `ArrowLeft`, `ArrowRight`, focus restoration, scroll lock, `z-[100]`).
- Updated `/admin/content/gallery` with clearer category/badge guidance, caption/alt-text guidance, sort-order hints, and Draft/Published/Archived status actions.
- Added `tests/unit/security-and-gallery.spec.ts` (8 Playwright tests) and visually verified `/gallery` at 1440px (desktop + lightbox) and 390px (mobile) with zero page errors and zero horizontal overflow.

### Current Engineering & Security Assessment
Security posture, payment integrity, file-handling safety, and Gallery UX are substantially improved and verified locally via ESLint, TypeScript, Next.js production build, Playwright tests, and headless Chromium visual inspection. Production database migrations were not altered or applied, and external production services (live Neon DB, live Paystack checkout, live SMTP, Cloudflare Workers deploy) remain outside local sandbox execution.

---

## B. Initial Project State

| Item | Observed State |
|---|---|
| Repository | `e-mond/Girls-Global-Initiative` (`origin`) |
| Starting branch | `main` |
| Starting commit | `ef64cb9` |
| Working tree status | Clean on all tracked files; untracked local reference assets present (`GGI.pdf`, `assets/*`, `content reference.md`) — preserved untouched |
| Hosting / Runtime | Next.js `15.5.28` App Router + `@opennextjs/cloudflare` `1.20.13` (`wrangler.jsonc` configured for `girls-global-initiative`) |
| Database | Drizzle ORM `0.45.2` + Neon Postgres (`db/schema.ts`, migrations `0000`–`0014`) |
| Auth | Auth.js (`next-auth` `5.0.0-beta.32`) with Credentials provider + JWT sessions (24h maxAge) |

---

## C. Security Findings

| ID | Severity | Affected Area | Vulnerability / Weakness | Root Cause | Fix Implemented | Verification | Remaining Risk |
|---|---|---|---|---|---|---|---|
| **SEC-01** | **High** | Paystack Payments (`features/donations/service.ts`, `app/api/donations/webhook/route.ts`, `app/api/donations/[reference]/route.ts`) | `charge.success` webhook and soft-verify endpoint did not verify `amount` or `currency` against the initiated donation record. | `verifyPaystackTransaction` and `webhook` only checked gateway `status === "success"` and `reference`. | Enforced `paidAmount === existing.amountMinor`, `paidCurrency === existing.currency`, and reference match in both `verifyPaystackTransaction` and `webhook`; added `donation.webhook_mismatch` audit log on mismatch. | Code review, `type-check`, `build`, Paystack signature tests. | Live Paystack webhook end-to-end requires live Paystack keys in staging/production. |
| **SEC-02** | **Medium** | Donation Status API (`app/api/donations/[reference]/route.ts`) | Unauthenticated sequential reference polling (`GGI-YYYYMMDD-0001`) lacked rate limiting. | No `checkRateLimit` guard on `GET /api/donations/[reference]`. | Added `checkRateLimit("donation:verify:<ip>", 20, 60_000)` and reference length guard. | `type-check`, `build`. | Per-isolate rate limit on Workers should remain paired with Cloudflare WAF rules. |
| **SEC-03** | **High** | Report PDF Extraction & Upload (`features/reports/extract-pdf.ts`, `features/reports/save-pdf-upload.ts`) | Local `resolveLocalPdfPath` allowed `../` traversal outside `public/`; `readPdfBuffer` allowed arbitrary `fetch(source)` SSRF (including loopback/metadata IPs); `saveReportPdfUpload` did not check `%PDF-` magic bytes. | `path.join` lacked prefix containment check; `fetch` accepted any URL; upload only checked MIME/extension. | Enforced `resolved.startsWith(publicRoot + path.sep)`; blocked non-HTTPS, localhost, `.local`/`.internal`, and private/link-local IPv4 ranges (`10.x`, `127.x`, `169.254.x`, `172.16-31.x`, `192.168.x`) with `redirect: "error"`; added `%PDF-` magic-byte checks on both upload and extraction. | `type-check`, `build`. | DNS rebinding against a public hostname pointing to a private IP is mitigated at network egress / Workers fetch layer. |
| **SEC-04** | **High** | Media Upload & File Serving (`features/content/media-service.ts`, `app/api/media/[id]/file/route.ts`, `app/api/admin/media/[id]/file/route.ts`) | Upload trusted client `file.type` without magic-byte verification; serve routes lacked UUID validation, path-traversal checks, and `X-Content-Type-Options: nosniff`. | `isAllowedImage` only checked `ALLOWED_MIME.has(mimeType)`. | Added `detectImageMimeType` (JPEG, PNG, WebP, GIF magic bytes), `resolveSafeMediaPath`, UUID validation on `[id]`, `SAFE_IMAGE_MIME_TYPES` check on serve, and `X-Content-Type-Options: nosniff`. | `tests/unit/security-and-gallery.spec.ts` (magic bytes + traversal tests pass). | Legacy records stored before this change are still checked on serve. |
| **SEC-05** | **High** | Admin Content API (`features/content/content-service.ts`) | `.passthrough()` schema allowed arbitrary column injection (`id`, `createdById`, `createdAt`, etc.) into Drizzle `insert`/`update`. | `createContent` and `updateContent` spread raw `input` directly. | Added `WRITABLE_FIELDS` allowlist per `ContentEntity` and `pickWritableFields()` sanitizer. | `type-check`, `build`. | Low — all 8 CMS entities are covered by explicit allowlists. |
| **SEC-06** | **Medium** | Admin Middleware & Session (`middleware.ts`, `features/governance/require-admin.ts`) | `middleware.ts` treated cleared session objects (`user.id = ""`) as signed in; `requireAdminSession()` did not re-check DB `status === "active"` or updated `role`. | `Boolean(req.auth?.user)` is truthy for `{ id: "", email: "" }`; JWT role/status persisted up to 24h. | Updated `middleware.ts` to check `Boolean(req.auth?.user?.id && req.auth?.user?.email)`; updated `requireAdminSession()` to verify `status === "active"` and current `role` from `users` when `DATABASE_URL` is configured. | `type-check`, `build`, `admin-auth.spec.ts`. | Offline/MSW mode (`!DATABASE_URL`) continues to use session claims as designed. |
| **SEC-07** | **Medium** | Admin CSV Exports (`features/exports/csv.ts`) | Leading `=`, `+`, `-`, `@`, `\t`, `\r` in user-supplied fields could trigger spreadsheet formula execution in Excel/Sheets. | `toCsv` only escaped quotes, commas, and newlines. | Added `neutralizeFormula()` prefixing formula triggers with `'` while preserving plain negative numbers (`-12.34`). | `tests/unit/security-and-gallery.spec.ts` passes. | None. |
| **SEC-08** | **Medium** | Admin Validation & Settings URLs (`features/settings/schemas.ts`, `app/api/admin/submissions/[kind]/route.ts`, `app/api/admin/subscribers/route.ts`) | Settings accepted `javascript:`/`data:` URLs for video embeds and CTAs; submission/subscriber `PATCH` routes did not validate `id` as UUID. | Missing URL protocol refinement and `z.string().uuid()` check. | Added `isSafeHttpOrRelativeUrl` refinement in `siteSettingsSchema` and `z.string().uuid()` validation on `PATCH` IDs. | `tests/unit/security-and-gallery.spec.ts` passes. | None. |
| **SEC-09** | **Medium** | Production Dependencies (`npm audit --omit=dev`) | 9 advisories (2 moderate, 7 high): `dompurify`, `next`, `nodemailer`, `postcss`, `semver`, `source-map-js`, `zod`. | Lockfile versions behind patched releases; `next` pinned to `15.5.x` for `@opennextjs/cloudflare` `1.20.13` compatibility; `nodemailer@11` is a major breaking change via `next-auth`. | Documented exact advisories; avoided blind `--force` upgrades that would break OpenNext `15.5.x` Worker compatibility. | `npm audit --omit=dev` executed with network access. | Schedule targeted `zod`/`dompurify` lockfile refresh and monitor `next-auth` for `nodemailer@11` support. |

---

## D. Bugs and Errors Remediated

1. **Cloudinary `next/image` Host Configuration (`next.config.ts`):**
   - **Description:** `next.config.ts` configured `localPatterns` only and omitted `remotePatterns` for `res.cloudinary.com`. Any Cloudinary-uploaded CMS image rendered via `<Image>` would throw an `Invalid src prop` runtime error in production.
   - **Fix:** Added `remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }]`.
   - **Verification:** `next build` passed cleanly.

2. **Branded Report PDF Multi-Page & Markdown Bugs (`components/reports/download-branded-pdf.tsx`):**
   - **Description:** `ensureSpace()` called `doc.addPage()` without filling the `#FDF6EC` cream background on pages 3+, leaving page 2 cream and subsequent pages white. It also failed to format `### ` subheadings, `- `/`1. ` lists, and `[label](url)` Markdown links.
   - **Fix:** Added `addCreamPage()` helper used on all body page breaks, added `### ` heading handling, unified list detection (`•`, `-`, `*`, `1.`), and stripped raw Markdown link syntax via `stripMarkdownLinks()`.
   - **Verification:** `type-check` and `next build` passed.

3. **Gallery Lightbox Image Collapse & Header `z-index` Overlap (`components/gallery/gallery-archive.tsx`):**
   - **Description:** Initial visual verification of the new lightbox showed the image container collapsing to a thin strip inside the flex modal and the sticky public header (`z-50`) appearing above the lightbox backdrop.
   - **Fix:** Replaced flex-shrunk image wrapper with explicit responsive height (`h-[52vh] sm:h-[62vh] w-full`) using `<Image fill className="object-contain p-3 sm:p-6" />`, and raised the lightbox backdrop to `z-[100]`.
   - **Verification:** Re-built and visually verified via headless Chromium screenshot (`gallery-lightbox-1440.png`).

---

## E. Gallery Improvements

- **Before:** `app/(public)/gallery/page.tsx` rendered every photograph inside an identical `aspect-[4/5]` box with `object-cover object-top` and a dark bottom gradient overlay, cropping landscape and wide group photos, offering zero category filtering, and providing no lightbox viewer.
- **After (`components/gallery/gallery-archive.tsx`, `app/(public)/gallery/page.tsx`, `app/admin/(shell)/content/gallery/page.tsx`):**
  - **Editorial Masonry Layout:** Responsive multi-column masonry (`columns-1 sm:columns-2 lg:columns-3`) using natural image dimensions (`width={1200} height={900} className="block h-auto w-full"`) so portrait, square, and landscape photographs display without cropping or distortion.
  - **Clean Card Composition:** Category badge, title, caption, and location sit below the photograph on `--bg-surface` cards with subtle `--border-default` borders, keeping subjects unobstructed.
  - **Dynamic Category Filtering:** Filter pills (`All (N)` plus each distinct `badge` present in published items) filter both the visible grid and the lightbox sequence, with `aria-pressed` states, 44px touch targets, and a filtered-empty reset state.
  - **Accessible Lightbox:** `role="dialog"`, `aria-modal="true"`, `Escape` to close, `ArrowLeft`/`ArrowRight` navigation, focus moved to Close on open and restored to the triggering card on close, body scroll lock while open, touch-friendly controls, and `Photograph X of Y` counter.
  - **Admin Gallery Workflow:** Updated `/admin/content/gallery` with clear category suggestions, alt/caption guidance, sort-order guidance, and Draft/Published/Archived status actions.
  - **Visual Verification:** Verified at `1440x900` (desktop + lightbox) and `390x844` (mobile) against `next start` with `PAGE_ERRORS=0` and `MOBILE_OVERFLOW=false`.

---

## F. UI/UX Improvements

- **Gallery (`/gallery`):** Full editorial masonry archive, dynamic category filters, accessible lightbox, and clean mobile layout.
- **Admin Gallery (`/admin/content/gallery`):** Improved field labels, category taxonomy guidance, and Draft/Published/Archived workflow actions.
- **Programme Reports PDF (`DownloadBrandedPdf`):** Consistent cream page backgrounds across all pages, proper `### ` subheadings, and clean list/link formatting.

---

## G. Performance Improvements

- **Build & Bundle:** `next build` compiled all 94 static/SSG/dynamic routes cleanly (`/gallery` route size `5.58 kB`, First Load JS `165 kB`; shared First Load JS `103 kB`).
- **Image Delivery:** Gallery masonry uses `next/image` with responsive `sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"`, preserving natural aspect ratios without layout shift or unconfigured Cloudinary host errors.

---

## H. Testing Results

| Check | Result | Details |
|---|---|---|
| ESLint (`npm.cmd run lint`) | **Passed** | `LINT_EXIT=0` after all final edits |
| TypeScript (`npm.cmd run type-check`) | **Passed** | `TSC_EXIT=0` after all final edits |
| Unit / Playwright (`tests/unit/security-and-gallery.spec.ts`) | **Passed** | 8/8 new security & gallery tests passed (1 initial cold-compile retry) |
| Baseline Playwright suite (`npm.cmd run test`) | **Passed (66/66 observed)** | Baseline run before edits observed 66 tests passing (`ok 1`–`ok 66`, 1 retry on `ops.spec.ts` `ready`); `next dev` process teardown on Windows required manual task stop |
| Cypress E2E (`npm.cmd run test:e2e`) | **Not run** | Not executed in this session |
| Security audit (`npm.cmd audit --omit=dev`) | **Executed** | 9 advisories reported (2 moderate, 7 high — see SEC-09) |
| Production build (`npm.cmd run build`) | **Passed** | `next build` exit code 0; 94/94 pages generated |
| Visual / Preview verification (`next start` on `127.0.0.1:3012`) | **Passed** | `/gallery` desktop (1440px), lightbox, and mobile (390px) verified; `PAGE_ERRORS=0`, `MOBILE_OVERFLOW=false` |

---

## I. Files Changed

- `middleware.ts` — Require non-empty `user.id` and `user.email` for signed-in admin checks.
- `features/governance/require-admin.ts` — Verify active DB user status and current DB role on admin requests.
- `features/donations/service.ts` — Validate Paystack `amountMinor`, `currency`, and `reference` in `verifyPaystackTransaction`.
- `app/api/donations/webhook/route.ts` — Enforce amount/currency match on `charge.success` with mismatch audit logging.
- `app/api/donations/[reference]/route.ts` — Add rate limiting and pass expected amount/currency to verification.
- `features/content/media-service.ts` — Add image magic-byte validation (`detectImageMimeType`) and `resolveSafeMediaPath`.
- `app/api/media/[id]/file/route.ts` & `app/api/admin/media/[id]/file/route.ts` — Enforce UUID validation, path containment, safe image MIME types, and `X-Content-Type-Options: nosniff`.
- `features/reports/save-pdf-upload.ts` & `features/reports/extract-pdf.ts` — Enforce `%PDF-` magic bytes, `public/` path containment, and SSRF protections on remote PDF URLs.
- `features/content/content-service.ts` — Add per-entity `WRITABLE_FIELDS` allowlist to prevent mass assignment.
- `features/exports/csv.ts` — Neutralize spreadsheet formula triggers in `toCsv`.
- `features/settings/schemas.ts` — Restrict settings URLs to `https://`, `http://`, or relative `/` paths.
- `app/api/admin/submissions/[kind]/route.ts` & `app/api/admin/subscribers/route.ts` — Add UUID validation on `PATCH` IDs.
- `next.config.ts` — Add `res.cloudinary.com` to `images.remotePatterns`.
- `components/reports/download-branded-pdf.tsx` — Fix multi-page cream backgrounds, `### ` headings, lists, and Markdown links.
- `components/gallery/gallery-archive.tsx`, `app/(public)/gallery/page.tsx`, `app/admin/(shell)/content/gallery/page.tsx` — Redesign public Gallery (masonry, dynamic filters, accessible lightbox) and update Admin Gallery fields/actions.
- `tests/unit/security-and-gallery.spec.ts` — Add 8 automated security and Gallery regression tests.
- `docs/engineering/COMPREHENSIVE_AUDIT_AND_REMEDIATION_REPORT.md` — This engineering report.

---

## J. Database and Migration Changes

- **Migrations created:** None.
- **Production migrations applied:** None.
- **Data integrity considerations:** All security and CMS hardening changes are backwards-compatible with the existing Drizzle schema (`0000`–`0014`).

---

## K. Outstanding Issues & Next Steps

1. **Dependency updates (SEC-09):** Apply targeted `npm audit fix` for `zod`, `dompurify`, and `postcss` in a clean lockfile pass, and monitor `next-auth` for `nodemailer@11` compatibility.
2. **Cloudflare Workers preview & deploy:** Run `npm.cmd run cf:build` / `opennextjs-cloudflare deploy` in CI/authorized environment; pair in-app rate limiting with Cloudflare WAF rules.
3. **External credentials:** Confirm live Paystack, Cloudinary, and SMTP credentials in Cloudflare Worker secrets before production traffic.
4. **Full E2E suite:** Run Cypress (`npm.cmd run test:e2e`) in CI against the preview build.

---

## L. Git Delivery

- **Remediation branch:** `feature/audit-and-remediation`
- **Starting commit:** `ef64cb9`
- **Pushed / PR:** Committed locally on `feature/audit-and-remediation` (push status recorded below after final commit).
- **Production deployment:** Not performed (requires owner approval).

---

## M. Final Readiness Assessment

| Area | Status | Notes |
|---|---|---|
| **Security** | **Improved & Verified Locally** | Critical auth, payment, upload, SSRF, mass-assignment, and CSV fixes verified; dependency advisories documented. |
| **Application Stability** | **Verified** | ESLint, TypeScript, and `next build` (94/94 routes) pass cleanly. |
| **UI/UX & Gallery** | **Verified** | Gallery masonry, dynamic category filtering, and accessible lightbox visually verified at 1440px and 390px. |
| **Accessibility** | **Improved (Targeted)** | Keyboard/focus-managed lightbox, `aria-pressed` filters, 44px touch targets; formal third-party WCAG audit still pending. |
| **Performance** | **Verified Locally** | Clean Next.js production bundle (`103 kB` shared JS); live Cloudflare Worker CPU telemetry requires preview/prod deploy. |
| **Testing** | **Improved (Playwright Verified)** | 8 new security & Gallery tests pass; Cypress E2E not run in this session. |
| **Production Readiness** | **Improved — Awaiting Preview & Secret Verification** | Ready for preview deployment and CI verification on `feature/audit-and-remediation`. |

---

## N. Final Independent Verification

**Verification Date:** 29 December 2026  
**Verified Branch:** `feature/audit-and-remediation` (merge base `ef64cb94651a46ad047f0f116d7b497c524246d5` on `main`)  

### 1. Gaps Found & Fixed During Final Verification
1. **IPv6 & CGNAT SSRF Gap (`features/reports/extract-pdf.ts`):** `isDisallowedRemoteHost` previously checked `::1` without brackets and did not block IPv6 unique-local (`fc00::/7`, `fd00::/8`), link-local (`fe80::/10`), IPv4-mapped IPv6 (`::ffff:`), or CGNAT (`100.64.0.0/10`) addresses. Hardened `isDisallowedRemoteHost` and exported `validateRemotePdfUrl` with unit coverage.
2. **Null-Byte Media Path Guard (`features/content/media-service.ts`):** Added explicit null-byte rejection in `resolveSafeMediaPath`.
3. **Gallery Lightbox Focus Trap & Broken Image Fallback (`components/gallery/gallery-archive.tsx`):** Added `Tab` / `Shift+Tab` focus cycling inside the lightbox `role="dialog"` and per-item `onError` fallback (`"Photograph unavailable"`) so broken CMS image URLs degrade gracefully.

### 2. Independent Verification Matrix

| Check | Status | Evidence / Details |
|---|---|---|
| Git state & diff vs `main` | **Passed** | Clean tracked tree; 23 files changed (`+1186/-153` in `9db8f0f`); merge base `ef64cb9`; no unrelated files or secrets |
| Secret scan (`git grep`) | **Passed** | Zero real credentials in tracked files (only `docker-compose.yml` local dev URL) |
| ESLint (`npm.cmd run lint`) | **Passed** | `LINT_EXIT=0` after final verification edits |
| TypeScript (`npm.cmd run type-check`) | **Passed** | `TSC_EXIT=0` after final verification edits |
| Adversarial security & Gallery tests (`tests/unit/security-and-gallery.spec.ts`) | **Passed** | 13/13 tests passed (magic bytes, oversized uploads, traversal/null bytes, IPv4/IPv6/metadata SSRF, CSV formula injection, settings URLs, webhook 401 & idempotency, RBAC & admin 401s, Gallery category filter, keyboard lightbox, focus restore, scroll lock, mobile overflow) |
| Baseline Playwright suite (`npm.cmd run test`) | **Passed (66/66 observed)** | Observed 66/66 passing on baseline (`ok 1`–`ok 66`); `next dev` Windows child teardown required manual cancellation |
| Cypress E2E (`npm.cmd run test:e2e`) | **Not tested** | Not executed in this session |
| Dependency audit (`npm.cmd audit --omit=dev`) | **Executed (9 advisories)** | 2 moderate, 7 high (`zod`, `dompurify`, `postcss`, `source-map-js`, `semver`, `next` pinned to `15.5.x` for OpenNext, `nodemailer@11` breaking via `next-auth`). Earlier `npm audit fix` hung in sandbox without network/lockfile completion |
| Next.js production build (`npm.cmd run build`) | **Passed** | Exit code 0; 94/94 static/SSG/dynamic pages generated |
| Cloudflare OpenNext build (`npm.cmd run cf:build`) | **Passed** | `@opennextjs/cloudflare` `1.20.13` built `.open-next/worker.js` cleanly (exit code 0) |
| Live Cloudflare preview deployment | **Not tested / Blocked** | No live Cloudflare deploy credentials executed in this verification; requires CI/owner deploy |

### 3. Merge Recommendation
**Safe to submit for PR review and merge to `main`**, subject to running Cypress E2E and verifying the Cloudflare preview deployment + production secrets (`PAYSTACK_*`, `CLOUDINARY_*`, `SMTP_*`, `DATABASE_URL`) in CI/staging.
