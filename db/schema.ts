import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Unit 3 schema — staff auth, CMS content, media metadata, audit.
 * Submission / donation / subscriber tables arrive in later units.
 */

export const staffRoleEnum = pgEnum("staff_role", ["administrator", "editor"]);
export const staffStatusEnum = pgEnum("staff_status", [
  "active",
  "invited",
  "disabled",
]);
export const contentStatusEnum = pgEnum("content_status", [
  "draft",
  "scheduled",
  "published",
  "archived",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: staffRoleEnum("role").notNull().default("editor"),
  status: staffStatusEnum("status").notNull().default("active"),
  passwordResetToken: text("password_reset_token"),
  passwordResetExpires: timestamp("password_reset_expires", {
    withTimezone: true,
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
});

const contentTimestamps = {
  status: contentStatusEnum("status").notNull().default("draft"),
  createdById: uuid("created_by_id").references(() => users.id),
  updatedById: uuid("updated_by_id").references(() => users.id),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
};

export const pillars = pgTable("pillars", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  detail: text("detail").notNull().default(""),
  icon: text("icon").notNull().default("sparkles"),
  colour: text("colour").notNull().default("navy"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...contentTimestamps,
});

export const teamMembers = pgTable("team_members", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  roleTitle: text("role_title").notNull(),
  bio: text("bio").notNull().default(""),
  photoMediaId: uuid("photo_media_id"),
  quote: text("quote"),
  callout1Title: text("callout_1_title"),
  callout1Body: text("callout_1_body"),
  callout2Title: text("callout_2_title"),
  callout2Body: text("callout_2_body"),
  callout3Title: text("callout_3_title"),
  callout3Body: text("callout_3_body"),
  isFounder: boolean("is_founder").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
  ...contentTimestamps,
});

export const challengeTags = pgTable("challenge_tags", {
  id: uuid("id").defaultRandom().primaryKey(),
  label: text("label").notNull(),
  icon: text("icon").notNull().default("tag"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...contentTimestamps,
});

export const galleryItems = pgTable("gallery_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  caption: text("caption").notNull().default(""),
  location: text("location"),
  imageMediaId: uuid("image_media_id"),
  /** Public image URL (media library URL or approved static path). */
  imageUrl: text("image_url"),
  badge: text("badge"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...contentTimestamps,
});

export const newsPosts = pgTable("news_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  summary: text("summary").notNull().default(""),
  body: text("body").notNull().default(""),
  imageUrl: text("image_url"),
  publishedOn: text("published_on"),
  /** `news` (default), `newsletter` (observances/campaign notes), or `report`. */
  kind: text("kind").notNull().default("news"),
  /** Original source PDF URL/path (not the branded generated PDF). */
  attachmentUrl: text("attachment_url"),
  /**
   * Report extraction lifecycle:
   * none | pending | extracted | needs_review | approved | failed
   */
  extractionStatus: text("extraction_status").notNull().default("none"),
  /** Admin-visible notes / uncertain extraction flags. */
  extractionNotes: text("extraction_notes"),
  /** Full raw text captured from the source PDF before editorial shaping. */
  extractedRaw: text("extracted_raw"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...contentTimestamps,
});

export const events = pgTable("events", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  summary: text("summary").notNull().default(""),
  body: text("body").notNull().default(""),
  location: text("location"),
  startsOn: text("starts_on"),
  endsOn: text("ends_on"),
  imageUrl: text("image_url"),
  /** Display host; defaults to Girls Global Initiative when empty. */
  hostLabel: text("host_label"),
  /**
   * Explicit programme lifecycle — never inferred as cancelled/postponed.
   * scheduled | cancelled | postponed
   */
  programmeStatus: text("programme_status").notNull().default("scheduled"),
  /** IANA timezone for date-based upcoming/past derivation. */
  timezone: text("timezone").default("Africa/Accra"),
  /** Revised date/time label when postponed. */
  revisedStartsOn: text("revised_starts_on"),
  /** Public explanation for cancellation or postponement. */
  statusNote: text("status_note"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...contentTimestamps,
});

export const testimonials = pgTable("testimonials", {
  id: uuid("id").defaultRandom().primaryKey(),
  quote: text("quote").notNull(),
  attribution: text("attribution").notNull(),
  roleLabel: text("role_label"),
  sortOrder: integer("sort_order").notNull().default(0),
  ...contentTimestamps,
});

export const advocacyContent = pgTable("advocacy_content", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  sortOrder: integer("sort_order").notNull().default(0),
  ...contentTimestamps,
});

export const mediaAssets = pgTable("media_assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  filename: text("filename").notNull(),
  storageKey: text("storage_key").notNull().unique(),
  mimeType: text("mime_type").notNull(),
  byteSize: integer("byte_size").notNull(),
  altText: text("alt_text").notNull(),
  url: text("url").notNull(),
  uploadedById: uuid("uploaded_by_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorUserId: uuid("actor_user_id").references(() => users.id),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  summary: text("summary").notNull(),
  metadata: text("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/** Legacy foundations table — retained for early migrations. */
export const schemaMeta = pgTable("schema_meta", {
  id: uuid("id").defaultRandom().primaryKey(),
  key: text("key").notNull().unique(),
  value: text("value"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const submissionStatusEnum = pgEnum("submission_status", [
  "new",
  "in_review",
  "accepted",
  "declined",
]);

export const volunteerApplications = pgTable("volunteer_applications", {
  id: uuid("id").defaultRandom().primaryKey(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone"),
  city: text("city"),
  interestArea: text("interest_area").notNull(),
  skills: text("skills").notNull().default(""),
  availability: text("availability").notNull().default(""),
  message: text("message").notNull().default(""),
  status: submissionStatusEnum("status").notNull().default("new"),
  statusUpdatedAt: timestamp("status_updated_at", { withTimezone: true }),
  statusUpdatedById: uuid("status_updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const partnershipRequests = pgTable("partnership_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  requesterName: text("requester_name").notNull(),
  email: text("email").notNull(),
  roleTitle: text("role_title").notNull(),
  organisation: text("organisation").notNull(),
  location: text("location").notNull(),
  message: text("message").notNull(),
  status: submissionStatusEnum("status").notNull().default("new"),
  statusUpdatedAt: timestamp("status_updated_at", { withTimezone: true }),
  statusUpdatedById: uuid("status_updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const contactMessages = pgTable("contact_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull(),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  status: submissionStatusEnum("status").notNull().default("new"),
  statusUpdatedAt: timestamp("status_updated_at", { withTimezone: true }),
  statusUpdatedById: uuid("status_updated_by_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const subscriberStatusEnum = pgEnum("subscriber_status", [
  "pending",
  "subscribed",
  "unsubscribed",
]);

export const newsletterSubscribers = pgTable("newsletter_subscribers", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  status: subscriberStatusEnum("status").notNull().default("pending"),
  confirmToken: text("confirm_token"),
  unsubscribeToken: text("unsubscribe_token").notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  unsubscribedAt: timestamp("unsubscribed_at", { withTimezone: true }),
  source: text("source").notNull().default("public"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const donationFrequencyEnum = pgEnum("donation_frequency", [
  "one_time",
  "monthly_intent",
]);

export const donationStatusEnum = pgEnum("donation_status", [
  "pending",
  "pending_verification",
  "success",
  "failed",
  "abandoned",
  "rejected",
]);

export const donationMethodEnum = pgEnum("donation_method", [
  "paystack",
  "direct",
]);

export const donations = pgTable("donations", {
  id: uuid("id").defaultRandom().primaryKey(),
  reference: text("reference").notNull().unique(),
  paystackEventId: text("paystack_event_id").unique(),
  amountMinor: integer("amount_minor").notNull(),
  currency: text("currency").notNull().default("GHS"),
  frequency: donationFrequencyEnum("frequency").notNull().default("one_time"),
  status: donationStatusEnum("status").notNull().default("pending"),
  method: donationMethodEnum("method").notNull().default("paystack"),
  donorName: text("donor_name"),
  donorEmail: text("donor_email"),
  isAnonymous: boolean("is_anonymous").notNull().default(false),
  channel: text("channel"),
  transferReference: text("transfer_reference"),
  donorNote: text("donor_note"),
  emailSentAt: timestamp("email_sent_at", { withTimezone: true }),
  emailLastError: text("email_last_error"),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/** Singleton site settings row (id always the fixed UUID). */
export const siteSettings = pgTable("site_settings", {
  id: uuid("id").primaryKey(),
  socialFacebook: text("social_facebook").notNull().default(""),
  socialInstagram: text("social_instagram").notNull().default(""),
  socialTiktok: text("social_tiktok").notNull().default(""),
  socialLinkedin: text("social_linkedin").notNull().default(""),
  footerContactEmail: text("footer_contact_email").notNull().default(""),
  seoDefaultTitle: text("seo_default_title").notNull().default(""),
  seoDefaultDescription: text("seo_default_description").notNull().default(""),
  ctaDonateUrl: text("cta_donate_url").notNull().default("/get-involved/donate"),
  ctaVolunteerUrl: text("cta_volunteer_url")
    .notNull()
    .default("/get-involved/volunteer"),
  ctaPartnerUrl: text("cta_partner_url").notNull().default("/partner"),
  /** Provider-agnostic iframe embed URL (YouTube/Vimeo/self-host). */
  storyVideoEmbedUrl: text("story_video_embed_url").notNull().default(""),
  founderVideoEmbedUrl: text("founder_video_embed_url").notNull().default(""),
  updatedById: uuid("updated_by_id").references(() => users.id),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/** Per-staff read receipts for aggregated admin notifications. */
export const adminNotificationReads = pgTable("admin_notification_reads", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  notificationKey: text("notification_key").notNull(),
  readAt: timestamp("read_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Per-staff notification category preferences. */
export const adminNotificationPreferences = pgTable(
  "admin_notification_preferences",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    submissions: boolean("submissions").notNull().default(true),
    donations: boolean("donations").notNull().default(true),
    newsletter: boolean("newsletter").notNull().default(true),
    content: boolean("content").notNull().default(true),
    account: boolean("account").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
);
