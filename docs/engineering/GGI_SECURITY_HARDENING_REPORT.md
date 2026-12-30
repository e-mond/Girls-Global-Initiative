# GGI Security Hardening Report

**Branch:** `feature/final-production-readiness` (building on merged PR #61 and PR #62)

---

## 1. Authentication, Session, and Role Enforcement
- **Admin Notification Endpoints (`/api/admin/notifications`, `/read`, `/preferences`):** All routes enforce `requireAdminSession()`, returning `401` for unauthenticated requests (`tests/unit/product-completion.spec.ts`).
- **Role Scoping:** `account` category notifications are filtered server-side in `features/admin/notifications-service.ts` to `administrator` role only; `editor` sessions do not receive account/admin-user alerts.
- **Degraded vs Durable Persistence Reporting:** `features/admin/notifications-service.ts` distinguishes `database`, `memory`, and `degraded` persistence modes, performs atomic batch `.onConflictDoNothing()` read inserts, throws on failed DB writes (HTTP `500`), and surfaces degraded-persistence warnings in the UI rather than pretending durability.

## 2. Destructive Action & Mutation Safeguards
- **Donation Rejection Confirmation:** Direct transfer rejection in `/admin/donations` requires explicit confirmation via `ConfirmDialog`.
- **Media Deletion Confirmation:** `/admin/content/media` uses accessible `ConfirmDialog` rather than `window.confirm`.
- **Duplicate Submission Prevention:** In-flight disabled states (`adding`, `updatingId`) across `/admin/submissions` and `/admin/subscribers`.
- **Filtered CSV Export:** Authenticated `fetch` + `Blob` downloads respecting active filters and server-side CSV formula-injection escaping.

## 3. Secret Scan & Dependency Audit Status
- **Tracked Source Secret Scan:** `git grep` for live Paystack, Stripe, Slack, Google, and private key prefixes across `app`, `components`, `features`, `lib`, `db`, and `docs` returned **0 matches**.
- **Production Dependency Audit (`npm.cmd audit --omit=dev`):**
  - **Resolved on this branch:** `next@15.5.31` & `eslint-config-next@15.5.31` + `npm audit fix` resolved all **3** direct `next` advisories (`GHSA-7qx7-33qx-rqx2`, `GHSA-f3mh-rxg3-f5g2`, `GHSA-pc58-hwjq-p385`) and `source-map-js` (`GHSA-68fv-2mgg-jv7q`, high).
  - **Remaining (5 vulnerable instances / 19 unique GHSAs):** `postcss <=8.5.22` via `next@15.5.31` (4 GHSAs requiring `next@16`) and `nodemailer@8.0.11` / `@auth/core` / `next-auth` (15 GHSAs requiring `nodemailer@11`). Tracked in [`docs/engineering/DEPENDENCY_UPGRADE_PLAN.md`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/docs/engineering/DEPENDENCY_UPGRADE_PLAN.md).
- **Inherited Security Controls:** Paystack signature/amount/currency verification, SSRF trusted-host allowlist (`features/reports/extract-pdf.ts`), CMS writable-field allowlists, and media magic-byte validation remain intact and verified.
