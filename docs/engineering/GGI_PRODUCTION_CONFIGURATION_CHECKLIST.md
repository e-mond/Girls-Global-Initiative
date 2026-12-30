# GGI Production Configuration Checklist

**Target Platform:** Cloudflare Workers (`@opennextjs/cloudflare` + Neon Postgres)  
**Target Domain:** `https://girlsglobalinitiative.org`

---

## 1. Required Database Migration (Before or During Deploy)
- [ ] Apply [`db/migrations/0015_admin_notifications.sql`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/db/migrations/0015_admin_notifications.sql) to Neon PostgreSQL (`admin_notification_reads` and `admin_notification_preferences` tables).
- *Note:* `features/admin/notifications-service.ts` includes an in-memory fallback so the UI does not crash if the migration has not yet run, but persistent cross-device read state and preferences require `0015_admin_notifications.sql`.

## 2. Cloudflare Worker Environment Variables & Secrets (Verify Set, Never Commit Values)
- [ ] `DATABASE_URL` — Neon Postgres pooled connection string
- [ ] `AUTH_SECRET` / `NEXTAUTH_SECRET` — Auth.js signing secret
- [ ] `NEXTAUTH_URL` / `NEXT_PUBLIC_SITE_URL` — `https://girlsglobalinitiative.org`
- [ ] `PAYSTACK_SECRET_KEY` & `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` — Live/test Paystack keys per environment
- [ ] `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (or R2 binding if configured)
- [ ] `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — Transactional email configuration

## 3. Cloudflare Dashboard Build Settings (Verified Against Screenshots)
- **Production Build Command:** `npm run build:cloudflare`
- **Production Deploy Command:** `npx opennextjs-cloudflare deploy`
- **Preview Build Command:** `npm run build:cloudflare`
- **Root Directory:** `/`

## 4. Pre-Merge & Release Gates
- [ ] Owner review of PR for `feature/ggi-product-completion` -> `main`
- [ ] GitHub Actions CI checks green
- [ ] Decision on major dependency upgrades (`next@16`, `nodemailer@11`) per [`docs/engineering/DEPENDENCY_UPGRADE_PLAN.md`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/docs/engineering/DEPENDENCY_UPGRADE_PLAN.md)
- [ ] Owner-authorised merge and Cloudflare deployment
