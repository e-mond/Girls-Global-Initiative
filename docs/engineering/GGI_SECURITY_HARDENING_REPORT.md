# GGI Security Hardening Report

**Branch:** `feature/ggi-product-completion`  
**Base:** `origin/main` (`01d8fbe7cb9ae5c3e3425dec51017191cbe9377b`)

---

## 1. Authentication, Session, and Role Enforcement
- **Admin Notification Endpoints (`/api/admin/notifications`, `/read`, `/preferences`):** All routes enforce `requireAdminSession()`, returning `401` for unauthenticated requests (`tests/unit/product-completion.spec.ts`).
- **Role Scoping:** `account` category notifications are filtered server-side in `features/admin/notifications-service.ts` to `administrator` role only; `editor` sessions do not receive account/admin-user alerts.
- **Database-Backed Read State:** Replaced client-side `localStorage` notification dismissal with per-user server persistence in `admin_notification_reads` and `admin_notification_preferences`.

## 2. Destructive Action & Mutation Safeguards
- **Donation Rejection Confirmation:** Direct transfer rejection in `/admin/donations` now requires explicit confirmation via `ConfirmDialog` rather than firing an immediate mutation.
- **Media Deletion Confirmation:** Replaced browser `window.confirm` in `/admin/content/media` with accessible `ConfirmDialog`.
- **Duplicate Submission Prevention:** Added `adding` / `updatingId` in-flight disabled states across `/admin/submissions` and `/admin/subscribers`.
- **Filtered CSV Export:** Replaced raw `<a href>` export links in `/admin/donations` and `/admin/submissions` with authenticated `fetch` + `Blob` downloads respecting active filters and existing server-side CSV formula-injection escaping.

## 3. Secret Scan & Dependency Audit Status
- **Tracked Source Secret Scan:** `git grep` for live Paystack, Stripe, Slack, Google, and private key prefixes across `app`, `components`, `features`, `lib`, `db`, and `docs` returned **0 matches**.
- **Production Dependency Audit (`npm.cmd audit --omit=dev`):** Reports **6** vulnerable package instances (`next`, `postcss`, `source-map-js`, `nodemailer`, `@auth/core` -> `nodemailer`, `next-auth` -> `nodemailer`). Major version upgrades (`next@16`, `nodemailer@11`) remain documented in [`docs/engineering/DEPENDENCY_UPGRADE_PLAN.md`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/docs/engineering/DEPENDENCY_UPGRADE_PLAN.md) and are **not** marked as accepted risks without explicit owner approval.
- **Inherited Security Controls:** Paystack signature/amount/currency verification, SSRF trusted-host allowlist (`features/reports/extract-pdf.ts`), CMS writable-field allowlists, and media magic-byte validation remain intact from `main`.
