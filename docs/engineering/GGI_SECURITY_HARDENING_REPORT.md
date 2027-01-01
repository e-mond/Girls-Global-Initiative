# GGI Security Hardening Report

**Updated:** 31 December 2026 (`feature/upgrade-nextjs-16`)

---

## 1. Authentication, Session, and Role Enforcement
- **Admin Notification Endpoints (`/api/admin/notifications`, `/read`, `/preferences`):** All routes enforce `requireAdminSession()`, returning `401` for unauthenticated requests (`tests/unit/product-completion.spec.ts`).
- **Role Scoping:** `account` category notifications are filtered server-side in `features/admin/notifications-service.ts` to `administrator` role only.
- **Degraded vs Durable Persistence Reporting:** `features/admin/notifications-service.ts` distinguishes `database`, `memory`, and `degraded` persistence modes, performs atomic batch `.onConflictDoNothing()` read inserts, throws on failed DB writes (HTTP `500`), and surfaces degraded-persistence warnings in the UI.

## 2. Destructive Action & Mutation Safeguards
- **Donation Rejection & Media Deletion:** Protected by `ConfirmDialog` confirmations; duplicate-submission guards (`adding`, `updatingId`) enforced across submissions/subscribers; CSV exports use authenticated `fetch` + `Blob` with formula-injection escaping.

## 3. Secret Scan & Dependency Audit Status
- **Tracked Source Secret Scan:** `git grep` across `app`, `components`, `features`, `lib`, `db`, and `docs` returned **0 matches**.
- **Production Dependency Audit (`npm.cmd audit --omit=dev`):**
  - **Resolved:** `next@16.5.3` + `eslint-config-next@16.5.3` + `@opennextjs/cloudflare@1.21.2` cleared **all** `next`, `postcss`, and `source-map-js` advisories (**0** remaining in Track A).
  - **Remaining (3 vulnerable instances / 15 unique GHSAs):** `nodemailer@8.0.11`, `@auth/core`, `next-auth` (constrained by `next-auth@5.0.0-beta.32` `peerDependencies: "^7.0.7 || ^8.0.5"`). Tracked in [`docs/engineering/DEPENDENCY_UPGRADE_PLAN.md`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/docs/engineering/DEPENDENCY_UPGRADE_PLAN.md) (`Deferred`).
- **Inherited Security Controls:** Paystack HMAC-SHA512 webhook + amount/currency verification, SSRF trusted-host allowlist (`features/reports/extract-pdf.ts`), CMS writable-field allowlists, and magic-byte upload validation remain intact and verified.
