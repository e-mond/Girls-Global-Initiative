import { randomUUID } from "crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  advocacyContent,
  challengeTags,
  events,
  galleryItems,
  newsPosts,
  pillars,
  teamMembers,
  testimonials,
} from "@/db/schema";
import type { ContentEntity, ContentStatus } from "@/features/governance/rbac";
import {
  isArchivedPublicContent,
  isLivePublicContent,
} from "@/lib/content/public-visibility";

export type ContentRecord = {
  id: string;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  [key: string]: unknown;
};

type MemoryStore = Record<ContentEntity, ContentRecord[]>;

const globalStore = globalThis as typeof globalThis & {
  __ggiContentStore?: MemoryStore;
};

function store(): MemoryStore {
  if (!globalStore.__ggiContentStore) {
    globalStore.__ggiContentStore = {
      pillars: seedPillars(),
      team_members: [],
      challenge_tags: seedTags(),
      gallery_items: [],
      testimonials: [],
      advocacy_content: [],
      news_posts: [],
      events: [],
    };
  }
  return globalStore.__ggiContentStore;
}

function seedPillars(): ContentRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: randomUUID(),
      slug: "rights-dignity",
      title: "Rights & dignity",
      description:
        "Helping girls understand their rights and speak up for dignity in their homes, schools and communities.",
      detail: "",
      icon: "sparkles",
      colour: "navy",
      sortOrder: 1,
      status: "draft",
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
    },
    {
      id: randomUUID(),
      slug: "health-wellbeing",
      title: "Health & wellbeing",
      description:
        "Opening space for menstrual health, reproductive knowledge and emotional wellbeing without shame.",
      detail: "",
      icon: "heart",
      colour: "magenta",
      sortOrder: 2,
      status: "draft",
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
    },
    {
      id: randomUUID(),
      slug: "confidence-growth",
      title: "Confidence & growth",
      description:
        "Building confidence through learning, leadership practice and safe spaces to grow.",
      detail: "",
      icon: "target",
      colour: "sky",
      sortOrder: 3,
      status: "draft",
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
    },
    {
      id: randomUUID(),
      slug: "mentorship-opportunity",
      title: "Mentorship & opportunity",
      description:
        "Connecting girls with mentors and pathways toward education and opportunity.",
      detail: "",
      icon: "users",
      colour: "cream",
      sortOrder: 4,
      status: "draft",
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
    },
  ];
}

function seedTags(): ContentRecord[] {
  const now = new Date().toISOString();
  const labels = [
    ["Poverty", "calendar"],
    ["Early pregnancy", "globe"],
    ["School dropout", "book"],
    ["Menstrual health", "droplet"],
    ["Lack of guidance", "check"],
    ["Limited opportunities", "briefcase"],
  ] as const;
  return labels.map(([label, icon], index) => ({
    id: randomUUID(),
    label,
    icon,
    sortOrder: index + 1,
    status: "draft" as const,
    createdAt: now,
    updatedAt: now,
    publishedAt: null,
  }));
}

function tableFor(entity: ContentEntity) {
  switch (entity) {
    case "pillars":
      return pillars;
    case "team_members":
      return teamMembers;
    case "challenge_tags":
      return challengeTags;
    case "gallery_items":
      return galleryItems;
    case "testimonials":
      return testimonials;
    case "advocacy_content":
      return advocacyContent;
    case "news_posts":
      return newsPosts;
    case "events":
      return events;
  }
}

const WRITABLE_FIELDS: Record<ContentEntity, readonly string[]> = {
  pillars: ["slug", "title", "description", "detail", "icon", "colour", "sortOrder", "status", "publishedAt"],
  team_members: [
    "name",
    "roleTitle",
    "bio",
    "photoMediaId",
    "quote",
    "callout1Title",
    "callout1Body",
    "callout2Title",
    "callout2Body",
    "callout3Title",
    "callout3Body",
    "isFounder",
    "sortOrder",
    "status",
    "publishedAt",
  ],
  challenge_tags: ["label", "icon", "sortOrder", "status", "publishedAt"],
  gallery_items: ["title", "caption", "location", "imageMediaId", "imageUrl", "badge", "sortOrder", "status", "publishedAt"],
  testimonials: ["quote", "attribution", "roleLabel", "sortOrder", "status", "publishedAt"],
  advocacy_content: ["title", "body", "sortOrder", "status", "publishedAt"],
  news_posts: [
    "title",
    "slug",
    "summary",
    "body",
    "imageUrl",
    "publishedOn",
    "kind",
    "attachmentUrl",
    "extractionStatus",
    "extractionNotes",
    "extractedRaw",
    "sortOrder",
    "status",
    "publishedAt",
  ],
  events: [
    "title",
    "slug",
    "summary",
    "body",
    "location",
    "startsOn",
    "endsOn",
    "imageUrl",
    "hostLabel",
    "programmeStatus",
    "timezone",
    "revisedStartsOn",
    "statusNote",
    "sortOrder",
    "status",
    "publishedAt",
  ],
};

function pickWritableFields(
  entity: ContentEntity,
  input: Record<string, unknown>,
): Record<string, unknown> {
  const allowed = new Set(WRITABLE_FIELDS[entity]);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (allowed.has(key)) {
      out[key] = value;
    }
  }
  return out;
}

function asDateOrNull(value: unknown): Date | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const parsed = new Date(String(value));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function serializeRow(row: Record<string, unknown>): ContentRecord {
  return {
    ...row,
    id: String(row.id),
    status: row.status as ContentStatus,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : String(row.createdAt),
    updatedAt:
      row.updatedAt instanceof Date
        ? row.updatedAt.toISOString()
        : String(row.updatedAt),
    publishedAt:
      row.publishedAt instanceof Date
        ? row.publishedAt.toISOString()
        : row.publishedAt
          ? String(row.publishedAt)
          : null,
  };
}

export async function listContent(
  entity: ContentEntity,
): Promise<ContentRecord[]> {
  const db = getDb();
  if (!db) {
    return [...store()[entity]].sort(
      (a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0),
    );
  }

  const table = tableFor(entity);
  const rows = await db.select().from(table).orderBy(asc(table.sortOrder));
  return rows.map((row) => serializeRow(row as Record<string, unknown>));
}

/** True when any CMS rows exist for the entity (any status). */
export async function hasContentRows(entity: ContentEntity): Promise<boolean> {
  const db = getDb();
  if (!db) {
    return store()[entity].length > 0;
  }
  const table = tableFor(entity);
  const [row] = await db.select({ id: table.id }).from(table).limit(1);
  return Boolean(row);
}

export async function getContent(
  entity: ContentEntity,
  id: string,
): Promise<ContentRecord | null> {
  const db = getDb();
  if (!db) {
    return store()[entity].find((item) => item.id === id) ?? null;
  }

  const table = tableFor(entity);
  const [row] = await db.select().from(table).where(eq(table.id, id)).limit(1);
  return row ? serializeRow(row as Record<string, unknown>) : null;
}

export async function createContent(
  entity: ContentEntity,
  input: Record<string, unknown>,
  actorId: string | null,
): Promise<ContentRecord> {
  const safeInput = pickWritableFields(entity, input);
  const now = new Date();
  const initialStatus = (safeInput.status as ContentStatus) ?? "draft";
  const payload = {
    ...safeInput,
    status: initialStatus,
    createdById: actorId,
    updatedById: actorId,
    publishedAt:
      initialStatus === "published" || initialStatus === "scheduled"
        ? asDateOrNull(safeInput.publishedAt) ?? now
        : null,
    createdAt: now,
    updatedAt: now,
  };

  const db = getDb();
  if (!db) {
    const record: ContentRecord = {
      id: randomUUID(),
      ...payload,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
      publishedAt: payload.publishedAt
        ? (payload.publishedAt as Date).toISOString()
        : null,
      status: payload.status as ContentStatus,
    };
    store()[entity].push(record);
    return record;
  }

  const table = tableFor(entity);
  const [row] = await db.insert(table).values(payload as never).returning();
  return serializeRow(row as Record<string, unknown>);
}

export async function updateContent(
  entity: ContentEntity,
  id: string,
  input: Record<string, unknown>,
  actorId: string | null,
): Promise<ContentRecord | null> {
  const existing = await getContent(entity, id);
  if (!existing) {
    return null;
  }

  const safeInput = pickWritableFields(entity, input);
  const nextStatus = (safeInput.status as ContentStatus | undefined) ?? existing.status;
  const now = new Date();
  let publishedAt: Date | null = null;
  if (nextStatus === "published") {
    publishedAt =
      asDateOrNull(safeInput.publishedAt) ??
      (existing.publishedAt ? new Date(existing.publishedAt) : now);
  } else if (nextStatus === "scheduled") {
    publishedAt =
      asDateOrNull(safeInput.publishedAt) ??
      (existing.publishedAt ? new Date(existing.publishedAt) : now);
  } else if (nextStatus === "archived") {
    publishedAt = existing.publishedAt
      ? new Date(existing.publishedAt)
      : null;
  }

  if ("publishedAt" in safeInput && nextStatus !== "draft") {
    const explicit = asDateOrNull(safeInput.publishedAt);
    if (explicit && (nextStatus === "published" || nextStatus === "scheduled")) {
      publishedAt = explicit;
    }
  }

  const db = getDb();
  if (!db) {
    const updated: ContentRecord = {
      ...existing,
      ...safeInput,
      status: nextStatus,
      updatedAt: now.toISOString(),
      publishedAt: publishedAt ? publishedAt.toISOString() : null,
    };
    store()[entity] = store()[entity].map((item) =>
      item.id === id ? updated : item,
    );
    return updated;
  }

  const table = tableFor(entity);
  const [row] = await db
    .update(table)
    .set({
      ...safeInput,
      status: nextStatus,
      updatedById: actorId,
      publishedAt,
      updatedAt: now,
    } as never)
    .where(eq(table.id, id))
    .returning();

  return row ? serializeRow(row as Record<string, unknown>) : null;
}

export async function deleteContent(
  entity: ContentEntity,
  id: string,
): Promise<boolean> {
  const db = getDb();
  if (!db) {
    const before = store()[entity].length;
    store()[entity] = store()[entity].filter((item) => item.id !== id);
    return store()[entity].length < before;
  }

  const table = tableFor(entity);
  const deleted = await db.delete(table).where(eq(table.id, id)).returning();
  return deleted.length > 0;
}

function filterLivePublicRows(
  items: ContentRecord[],
  options?: { includeArchived?: boolean },
): ContentRecord[] {
  return items.filter((item) => {
    if (options?.includeArchived && isArchivedPublicContent(item.status)) {
      return true;
    }
    return isLivePublicContent({
      status: item.status,
      publishedAt: item.publishedAt,
    });
  });
}

/** Live public rows (published + due scheduled). Soft-fails offline/unreachable DB. */
export async function listPublishedContent(
  entity: ContentEntity,
  options?: { limit?: number; includeArchived?: boolean },
): Promise<ContentRecord[]> {
  try {
    const limit =
      typeof options?.limit === "number" && options.limit > 0
        ? Math.floor(options.limit)
        : undefined;

    const db = getDb();
    if (!db) {
      const items = filterLivePublicRows([...store()[entity]], options).sort(
        (a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0),
      );
      return limit ? items.slice(0, limit) : items;
    }

    const table = tableFor(entity);
    const now = new Date();
    const statusFilter = options?.includeArchived
      ? inArray(table.status, ["published", "scheduled", "archived"])
      : inArray(table.status, ["published", "scheduled"]);

    const base = db
      .select()
      .from(table)
      .where(statusFilter)
      .orderBy(asc(table.sortOrder));
    const rows = await base;
    const live = rows
      .map((row) => serializeRow(row as Record<string, unknown>))
      .filter((item) => {
        if (options?.includeArchived && isArchivedPublicContent(item.status)) {
          return true;
        }
        return isLivePublicContent({
          status: item.status,
          publishedAt: item.publishedAt,
          now,
        });
      });
    return limit ? live.slice(0, limit) : live;
  } catch {
    return [];
  }
}

/** Archived news/content for public archive sections. */
export async function listArchivedContent(
  entity: ContentEntity,
  options?: { limit?: number },
): Promise<ContentRecord[]> {
  try {
    const limit =
      typeof options?.limit === "number" && options.limit > 0
        ? Math.floor(options.limit)
        : undefined;
    const db = getDb();
    if (!db) {
      const items = [...store()[entity]]
        .filter((item) => item.status === "archived")
        .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0));
      return limit ? items.slice(0, limit) : items;
    }
    const table = tableFor(entity);
    const base = db
      .select()
      .from(table)
      .where(eq(table.status, "archived"))
      .orderBy(asc(table.sortOrder));
    const rows = limit ? await base.limit(limit) : await base;
    return rows.map((row) => serializeRow(row as Record<string, unknown>));
  } catch {
    return [];
  }
}

function isPubliclyReadableNews(item: ContentRecord): boolean {
  if (item.status === "archived") return true;
  return isLivePublicContent({
    status: item.status,
    publishedAt: item.publishedAt,
  });
}

/** Single public news post by slug (live, due-scheduled, or archived). */
export async function getPublishedNewsBySlug(
  slug: string,
): Promise<ContentRecord | null> {
  const needle = slug.trim();
  if (!needle) return null;

  try {
    const db = getDb();
    if (!db) {
      return (
        store().news_posts.find(
          (item) =>
            String(item.slug ?? "").toLowerCase() === needle.toLowerCase() &&
            isPubliclyReadableNews(item),
        ) ?? null
      );
    }

    const [row] = await db
      .select()
      .from(newsPosts)
      .where(
        and(
          eq(newsPosts.slug, needle),
          inArray(newsPosts.status, ["published", "scheduled", "archived"]),
        ),
      )
      .limit(1);
    if (!row) return null;
    const record = serializeRow(row as Record<string, unknown>);
    return isPubliclyReadableNews(record) ? record : null;
  } catch {
    return null;
  }
}

/** Single published event by slug (avoids loading the full events table). */
export async function getPublishedEventBySlug(
  slug: string,
): Promise<ContentRecord | null> {
  const needle = slug.trim();
  if (!needle) return null;

  try {
    const db = getDb();
    if (!db) {
      return (
        store().events.find(
          (item) =>
            isLivePublicContent({
              status: item.status,
              publishedAt: item.publishedAt,
            }) &&
            String(item.slug ?? "").toLowerCase() === needle.toLowerCase(),
        ) ?? null
      );
    }

    const [row] = await db
      .select()
      .from(events)
      .where(
        and(
          eq(events.slug, needle),
          inArray(events.status, ["published", "scheduled"]),
        ),
      )
      .limit(1);
    if (!row) return null;
    const record = serializeRow(row as Record<string, unknown>);
    return isLivePublicContent({
      status: record.status,
      publishedAt: record.publishedAt,
    })
      ? record
      : null;
  } catch {
    return null;
  }
}

/** Published founder row only (avoids loading the full team table). */
export async function getPublishedFounder(): Promise<ContentRecord | null> {
  try {
    const db = getDb();
    if (!db) {
      return (
        store().team_members.find(
          (item) => item.status === "published" && Boolean(item.isFounder),
        ) ?? null
      );
    }

    const [row] = await db
      .select()
      .from(teamMembers)
      .where(
        and(eq(teamMembers.status, "published"), eq(teamMembers.isFounder, true)),
      )
      .orderBy(asc(teamMembers.sortOrder))
      .limit(1);
    return row ? serializeRow(row as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
