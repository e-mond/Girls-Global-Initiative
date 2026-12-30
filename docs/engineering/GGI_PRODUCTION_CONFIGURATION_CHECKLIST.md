# GGI Production Configuration & Release Checklist

**Target Platform:** Cloudflare Workers (`@opennextjs/cloudflare` + Neon Postgres)  
**Target Domain:** `https://girlsglobalinitiative.org`  
**Migration File:** [`db/migrations/0015_admin_notifications.sql`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/db/migrations/0015_admin_notifications.sql)

---

## 1. Pre-Migration Backup and Verification
- [ ] Take a Neon Postgres branch/snapshot backup before running schema changes.
- [ ] Verify `0014_*` (prior migrations) are already applied in the target Neon production database.
- [ ] Confirm `users` table exists with `id uuid PRIMARY KEY` (referenced by both new tables via `ON DELETE CASCADE`).

## 2. Migration Execution Instructions (Do NOT run automatically without owner approval)
Run against the target Neon database using Drizzle or `psql`:
```bash
# Option A: Drizzle kit migrate (using production DATABASE_URL in a secure shell)
npx drizzle-kit migrate

# Option B: Direct idempotent SQL execution
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/migrations/0015_admin_notifications.sql
```
*Note:* `0015_admin_notifications.sql` uses `CREATE TABLE IF NOT EXISTS` and `CREATE UNIQUE INDEX IF NOT EXISTS` and performs no destructive alterations on existing tables.

## 3. Migration Post-Checks
Verify tables and indexes exist:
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

## 4. Required Cloudflare Worker Environment Configuration
Verify all secrets and environment variables are set in Cloudflare Workers (never commit values):
- [ ] `DATABASE_URL` — Neon Postgres pooled connection string
- [ ] `AUTH_SECRET` / `NEXTAUTH_SECRET` — Auth.js signing secret
- [ ] `NEXTAUTH_URL` / `NEXT_PUBLIC_SITE_URL` — `https://girlsglobalinitiative.org`
- [ ] `PAYSTACK_SECRET_KEY` & `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` — Live/test Paystack keys per environment
- [ ] `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- [ ] `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` — Transactional email configuration

Cloudflare Build Settings (verified):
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
- [ ] Track major dependency upgrade plan ([`docs/engineering/DEPENDENCY_UPGRADE_PLAN.md`](file:///c:/Users/eddie/OneDrive/Desktop/GGI/docs/engineering/DEPENDENCY_UPGRADE_PLAN.md)) for separate owner-approved scheduling.
