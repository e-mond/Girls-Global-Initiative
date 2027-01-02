# GGI Production Configuration & Release Checklist

**Target Platform:** Cloudflare Workers (`@opennextjs/cloudflare` + Neon Postgres)  
**Target Domain:** `https://girlsglobalinitiative.org`  
**Migration File:** [`db/migrations/0015_admin_notifications.sql`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/db/migrations/0015_admin_notifications.sql)

---

## 1. Pre-Migration Backup and Verification
- **Verified Production Target (Read-Only Check, 2 Jan 2027):** Host `ep-little-forest-zafeu8yj-pooler.c-2.eu-west-2.aws.neon.tech`, database `neondb` (`sslmode=require`).
- **Observed Schema State:** `users` table present; `drizzle.__drizzle_migrations` has 15 entries (`0000`–`0014`); `admin_notification_reads` and `admin_notification_preferences` are **not yet applied** (0 partial objects).
- **Stage B Safeguard Status:** Execution stopped safely prior to running SQL because `neonctl` / `NEON_API_KEY` is not available in the workspace to create and confirm a Neon snapshot backup.
- [ ] **Awaiting GGI approval:** Create and confirm a Neon Postgres snapshot/branch backup in Neon Console before running `0015_admin_notifications.sql`.

## 2. Migration Execution Instructions (Do NOT run automatically without owner approval)
```bash
# Option A: Drizzle kit migrate (using production DATABASE_URL in a secure shell)
npx drizzle-kit migrate

# Option B: Direct idempotent SQL execution
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0015_admin_notifications.sql
```
*Note:* `0015_admin_notifications.sql` uses `CREATE TABLE IF NOT EXISTS` and `CREATE UNIQUE INDEX IF NOT EXISTS` and performs no destructive alterations on existing tables.

## 3. Migration Post-Checks
```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('admin_notification_reads', 'admin_notification_preferences');

SELECT indexname
FROM pg_indexes
WHERE tablename = 'admin_notification_reads';
```
Expected: both tables present and `admin_notification_reads_user_key_idx` unique index present.

## 4. Cloudflare Worker Environment Configuration Inventory

### Already Configured in [`wrangler.jsonc`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/wrangler.jsonc) (`vars` — Verified)
- `AUTH_URL`: `https://girlsglobalinitiative.org`
- `NEXT_PUBLIC_SITE_URL`: `https://girlsglobalinitiative.org`
- `NEXT_PUBLIC_ENABLE_MSW`: `false`
- `NEXT_PUBLIC_MOCK_API`: `false`
- `BING_SITE_VERIFICATION`: configured
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_FOLDER`: configured
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_FROM`, `SMTP_REPLY_TO`: configured
- `ORG_ACCOUNT_NAME`, `ORG_MOBILE_MONEY`: configured

### Required Secrets in Cloudflare Worker Settings → Variables and Secrets (Awaiting Owner Verification)
- [ ] `DATABASE_URL` — Neon Postgres pooled connection string (Required)
- [ ] `AUTH_SECRET` (or `NEXTAUTH_SECRET`) — Auth.js signing secret (Required)
- [ ] `PAYSTACK_SECRET_KEY` — Paystack secret key (Required for online donations & webhook verification)
- [ ] `PAYSTACK_PUBLIC_KEY` — Paystack public key (Required for online checkout)
- [ ] `PAYSTACK_WEBHOOK_SECRET` — Paystack webhook signing secret if distinct from `PAYSTACK_SECRET_KEY` (Recommended)
- [ ] `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — Cloudinary signed uploads (Required for media uploads)
- [ ] `SMTP_PASS` — SMTP password / app password (Required for transactional email)

### Optional Runtime Variables
- `REPORTS_ALLOWED_PDF_HOSTS` — Comma-separated extra trusted HTTPS hostnames for remote PDF extraction (defaults to `res.cloudinary.com`, `girlsglobalinitiative.org`, `www.girlsglobalinitiative.org`)
- `STAFF_NOTIFY_EMAIL` — Staff notification recipient address
- `ORG_BANK_NAME`, `ORG_ACCOUNT_NUMBER`, `ORG_TRANSFER_NOTES` — Additional direct transfer display details
- `GOOGLE_SITE_VERIFICATION` — Optional Search Console verification meta tag

### Cloudflare Build Settings (Verified)
- **Production Build Command:** `npm run build:cloudflare`
- **Production Deploy Command:** `npx opennextjs-cloudflare deploy`
- **Root Directory:** `/`

## 5. Safe Notification Smoke Tests (Post-Deploy & Post-Migration)
- [ ] Unauthenticated `GET /api/admin/notifications` returns `401`.
- [ ] Sign in as a staff user, open the topbar bell, and verify `"persistence": "database"` (no degraded-persistence warning banner).
- [ ] Mark one notification as read, reload `/admin/notifications`, and confirm the read state persists across page reloads.
- [ ] Toggle a preference on `/admin/notifications`, reload, and confirm the preference persists.

## 6. Rollback and Recovery Considerations
- **Application rollback:** Redeploy previous Cloudflare Worker version if needed; `0015_admin_notifications.sql` is additive and does not break prior application versions.
- **Database rollback (only if strictly required):**
  ```sql
  DROP TABLE IF EXISTS "admin_notification_reads";
  DROP TABLE IF EXISTS "admin_notification_preferences";
  ```
- **Degraded behavior if code deploys before migration:** `features/admin/notifications-service.ts` detects database errors, returns `persistence: "degraded"`, surfaces a warning banner in the admin UI, and returns `500` on failed DB writes rather than claiming false durability.

## 7. Post-Release Monitoring
- [ ] Monitor Cloudflare Worker logs for `/api/admin/notifications*` `500` responses or Neon connection errors.
- [ ] Verify `/api/health` returns `200 OK` and `/` renders Events carousel & Gallery section cleanly.
- [ ] Track remaining dependency upgrades ([`docs/engineering/DEPENDENCY_UPGRADE_PLAN.md`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/docs/engineering/DEPENDENCY_UPGRADE_PLAN.md)).
