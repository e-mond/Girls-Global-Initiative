CREATE TABLE IF NOT EXISTS "admin_notification_reads" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "notification_key" text NOT NULL,
  "read_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "admin_notification_reads_user_key_idx"
  ON "admin_notification_reads" ("user_id", "notification_key");

CREATE TABLE IF NOT EXISTS "admin_notification_preferences" (
  "user_id" uuid PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "submissions" boolean DEFAULT true NOT NULL,
  "donations" boolean DEFAULT true NOT NULL,
  "newsletter" boolean DEFAULT true NOT NULL,
  "content" boolean DEFAULT true NOT NULL,
  "account" boolean DEFAULT true NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
