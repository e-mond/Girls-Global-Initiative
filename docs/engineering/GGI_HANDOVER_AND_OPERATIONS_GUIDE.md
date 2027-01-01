# GGI Handover & Operations Guide

**Platform:** Girls Global Initiative (`https://girlsglobalinitiative.org`)  
**Stack:** Next.js `16.5.3` (App Router), TypeScript, Tailwind CSS v4, Drizzle ORM, Neon PostgreSQL, Auth.js v5 (`next-auth`), Cloudinary, Paystack, SMTP (Nodemailer), Cloudflare Workers (`@opennextjs/cloudflare@1.21.2`).

---

## 1. Architecture Summary
- **Public Site (`app/(public)/`):** Homepage (Hero, Impact, Pillars, News, CMS-backed Events Carousel, Curated Gallery, CTA), Our Story, Founder, Team, What We Do, Programmes, Advocacy, Communities, Events, News, Gallery (masonry + accessible lightbox), Reports (branded PDF export), Donate (Paystack + Direct MoMo), Volunteer, Partner, Contact, Newsletter, and Legal pages.
- **Staff Admin (`app/admin/(shell)/`):** Protected by Auth.js (`middleware.ts` + `requireAdminSession()`). Supports Overview, Notifications & Preferences, Submissions, Donations, Subscribers & Broadcast, Content (Events, Gallery, News, Reports, Pillars, Team, Testimonials, Advocacy, Challenge Tags), Media Library, Users (`administrator` only), Settings (`administrator` only), Privacy (`administrator` only), and Audit Logs (`administrator` only).

## 2. Production Configuration & Migrations
- **Environment Variables:** Non-secret `vars` live in [`wrangler.jsonc`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/wrangler.jsonc); secrets (`DATABASE_URL`, `AUTH_SECRET`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `SMTP_PASS`) are configured in Cloudflare Worker Settings → Variables and Secrets.
- **Live `/api/ready` Probe (31 Dec 2026):** `database: "ok"`, `authSecret: "ok"`, `smtp: "ok"`, `paystack: "missing"`.
- **Database Migration `0015_admin_notifications.sql`:** Must be applied to production Neon PostgreSQL per [`GGI_PRODUCTION_CONFIGURATION_CHECKLIST.md`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/docs/engineering/GGI_PRODUCTION_CONFIGURATION_CHECKLIST.md) after a Neon snapshot backup.

## 3. Staff Operations
- **Donations:** Paystack checkout automatically verifies amount, currency (`GHS`), and HMAC-SHA512 webhook signature (`POST /api/donations/webhook`) with atomic idempotency. Direct MoMo transfers enter as `pending_verification` and must be verified or rejected (with confirmation dialog) in `/admin/donations`.
- **Content & Media:** Upload images/PDFs in `/admin/content/media` (magic-byte validated). Gallery items support category filtering and preserve natural aspect ratios. Reports support Markdown editing and branded multi-page PDF download.
- **Notifications:** Topbar bell polls `/api/admin/notifications` every 60 seconds while the tab is visible (no Web Push). Read state and category preferences persist per user in Neon once `0015_admin_notifications.sql` is applied; if the DB is unavailable, the UI displays a degraded-persistence warning.

## 4. Backup, Recovery & Monitoring
- **Database Backups:** Use Neon Console snapshots/branching before applying migrations.
- **Worker Monitoring:** Monitor `GET /api/health` (`200 OK`), `GET /api/ready`, and Cloudflare Observability logs for Worker runtime errors.
- **Rollback:** Roll back Cloudflare Worker deployments in Cloudflare Dashboard → Workers & Pages → `girls-global-initiative` → Deployments.
