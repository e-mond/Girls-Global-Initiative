import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import {
  adminNotificationPreferences,
  adminNotificationReads,
  auditLogs,
} from "@/db/schema";
import { listContent } from "@/features/content/content-service";
import { listDonations } from "@/features/donations/service";
import type { StaffRole } from "@/features/governance/rbac";
import { listSubscribers } from "@/features/newsletter/service";
import { listSubmissions } from "@/features/submissions/service";

export type NotificationCategory =
  | "submission"
  | "donation"
  | "newsletter"
  | "content"
  | "account";

export type PersistenceMode = "database" | "memory" | "degraded";

export type StaffNotificationItem = {
  id: string;
  title: string;
  href: string;
  createdAt: string;
  when: string;
  kind: NotificationCategory;
  isRead: boolean;
  readAt: string | null;
};

export const notificationPreferencesSchema = z.object({
  submissions: z.boolean(),
  donations: z.boolean(),
  newsletter: z.boolean(),
  content: z.boolean(),
  account: z.boolean(),
});

export type NotificationPreferences = z.infer<
  typeof notificationPreferencesSchema
>;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  submissions: true,
  donations: true,
  newsletter: true,
  content: true,
  account: true,
};

type MemoryNotificationState = {
  reads: Map<string, Map<string, string>>;
  prefs: Map<string, NotificationPreferences>;
};

const globalNotifications = globalThis as typeof globalThis & {
  __ggiNotifications?: MemoryNotificationState;
};

function memoryStore(): MemoryNotificationState {
  if (!globalNotifications.__ggiNotifications) {
    globalNotifications.__ggiNotifications = {
      reads: new Map(),
      prefs: new Map(),
    };
  }
  return globalNotifications.__ggiNotifications;
}

function relativeLabel(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const diffMs = Date.now() - then;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return mins <= 1 ? "Just now" : `${mins} minutes ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 48) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export async function getNotificationPreferences(
  userId: string,
): Promise<{ preferences: NotificationPreferences; persistence: PersistenceMode }> {
  const db = getDb();
  if (!db) {
    return {
      preferences:
        memoryStore().prefs.get(userId) ?? { ...DEFAULT_NOTIFICATION_PREFERENCES },
      persistence: "memory",
    };
  }
  try {
    const [row] = await db
      .select()
      .from(adminNotificationPreferences)
      .where(eq(adminNotificationPreferences.userId, userId))
      .limit(1);
    if (!row) {
      return {
        preferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },
        persistence: "database",
      };
    }
    return {
      preferences: {
        submissions: row.submissions,
        donations: row.donations,
        newsletter: row.newsletter,
        content: row.content,
        account: row.account,
      },
      persistence: "database",
    };
  } catch {
    return {
      preferences: { ...DEFAULT_NOTIFICATION_PREFERENCES },
      persistence: "degraded",
    };
  }
}

export async function updateNotificationPreferences(
  userId: string,
  prefs: NotificationPreferences,
): Promise<{ preferences: NotificationPreferences; persistence: PersistenceMode }> {
  const db = getDb();
  if (!db) {
    memoryStore().prefs.set(userId, { ...prefs });
    return { preferences: { ...prefs }, persistence: "memory" };
  }
  const now = new Date();
  await db
    .insert(adminNotificationPreferences)
    .values({
      userId,
      ...prefs,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: adminNotificationPreferences.userId,
      set: {
        ...prefs,
        updatedAt: now,
      },
    });
  return { preferences: { ...prefs }, persistence: "database" };
}

async function getReadMap(
  userId: string,
): Promise<{ map: Map<string, string>; persistence: PersistenceMode }> {
  const db = getDb();
  if (!db) {
    return {
      map: memoryStore().reads.get(userId) ?? new Map(),
      persistence: "memory",
    };
  }
  try {
    const rows = await db
      .select({
        notificationKey: adminNotificationReads.notificationKey,
        readAt: adminNotificationReads.readAt,
      })
      .from(adminNotificationReads)
      .where(eq(adminNotificationReads.userId, userId));
    const map = new Map<string, string>();
    for (const row of rows) {
      map.set(row.notificationKey, row.readAt.toISOString());
    }
    return { map, persistence: "database" };
  } catch {
    return { map: new Map(), persistence: "degraded" };
  }
}

async function listAdminAccountEvents(
  limit = 8,
): Promise<Omit<StaffNotificationItem, "when" | "isRead" | "readAt">[]> {
  const db = getDb();
  if (!db) return [];
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const actions = [
    "user.invited",
    "user.role_changed",
    "user.disabled",
    "user.reenabled",
  ] as const;
  try {
    const rows = await db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        summary: auditLogs.summary,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .where(
        and(
          inArray(auditLogs.action, [...actions]),
          gte(auditLogs.createdAt, since),
        ),
      )
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);
    return rows.map((row) => ({
      id: `acct-${row.id}`,
      title: row.summary,
      href: "/admin/users",
      createdAt: row.createdAt.toISOString(),
      kind: "account" as const,
    }));
  } catch {
    return [];
  }
}

export async function listStaffNotifications(input: {
  userId: string;
  role: StaffRole;
  limit?: number;
  unreadOnly?: boolean;
}): Promise<{
  items: StaffNotificationItem[];
  unreadCount: number;
  persistence: PersistenceMode;
}> {
  const limit = Math.min(Math.max(input.limit ?? 30, 1), 60);
  const [{ preferences: prefs, persistence: prefMode }, { map: readMap, persistence: readMode }] =
    await Promise.all([
      getNotificationPreferences(input.userId),
      getReadMap(input.userId),
    ]);
  const persistence: PersistenceMode =
    prefMode === "degraded" || readMode === "degraded"
      ? "degraded"
      : prefMode === "memory" || readMode === "memory"
        ? "memory"
        : "database";
  const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;

  const [
    volunteers,
    partnerships,
    contacts,
    donations,
    subscribers,
    events,
    newsPosts,
    accountEvents,
  ] = await Promise.all([
    prefs.submissions ? listSubmissions("volunteer").catch(() => []) : [],
    prefs.submissions ? listSubmissions("partnership").catch(() => []) : [],
    prefs.submissions ? listSubmissions("contact").catch(() => []) : [],
    prefs.donations ? listDonations().catch(() => []) : [],
    prefs.newsletter ? listSubscribers().catch(() => []) : [],
    prefs.content ? listContent("events").catch(() => []) : [],
    prefs.content ? listContent("news_posts").catch(() => []) : [],
    input.role === "administrator" && prefs.account
      ? listAdminAccountEvents(8)
      : Promise.resolve([]),
  ]);

  const raw: Omit<StaffNotificationItem, "when" | "isRead" | "readAt">[] = [
    ...accountEvents,
    ...volunteers
      .filter((item) => item.status === "new")
      .map((item) => ({
        id: `vol-${item.id}`,
        title: "New volunteer submission awaiting review",
        href: "/admin/submissions",
        createdAt: item.createdAt,
        kind: "submission" as const,
      })),
    ...partnerships
      .filter((item) => item.status === "new")
      .map((item) => ({
        id: `part-${item.id}`,
        title: "New partnership request awaiting review",
        href: "/admin/submissions",
        createdAt: item.createdAt,
        kind: "submission" as const,
      })),
    ...contacts
      .filter((item) => item.status === "new")
      .map((item) => ({
        id: `con-${item.id}`,
        title: "New contact enquiry awaiting review",
        href: "/admin/submissions",
        createdAt: item.createdAt,
        kind: "submission" as const,
      })),
    ...donations
      .filter((item) => {
        if (
          item.status !== "success" &&
          item.status !== "pending" &&
          item.status !== "pending_verification"
        ) {
          return false;
        }
        return new Date(item.createdAt).getTime() >= cutoff;
      })
      .slice(0, 10)
      .map((item) => ({
        id: `don-${item.id}-${item.status}`,
        title:
          item.status === "pending_verification"
            ? "Direct transfer awaiting verification"
            : item.status === "success"
              ? "Donation confirmed"
              : "Donation checkout initiated",
        href: "/admin/donations",
        createdAt: item.updatedAt || item.createdAt,
        kind: "donation" as const,
      })),
    ...subscribers
      .filter(
        (item) =>
          item.status === "subscribed" &&
          new Date(item.confirmedAt ?? item.createdAt).getTime() >= cutoff,
      )
      .slice(0, 6)
      .map((item) => ({
        id: `sub-${item.id}`,
        title: "New confirmed newsletter subscriber",
        href: "/admin/subscribers",
        createdAt: item.confirmedAt ?? item.createdAt,
        kind: "newsletter" as const,
      })),
    ...events
      .filter((item) => {
        const ts = new Date(item.updatedAt).getTime();
        return (
          ts >= cutoff &&
          (item.status === "published" ||
            item.programmeStatus === "cancelled" ||
            item.programmeStatus === "postponed")
        );
      })
      .slice(0, 6)
      .map((item) => ({
        id: `evt-${item.id}-${String(item.programmeStatus ?? item.status)}`,
        title:
          item.programmeStatus === "cancelled"
            ? `Event cancelled: ${String(item.title ?? "Event")}`
            : item.programmeStatus === "postponed"
              ? `Event postponed: ${String(item.title ?? "Event")}`
              : `Event published: ${String(item.title ?? "Event")}`,
        href: "/admin/content/events",
        createdAt: item.updatedAt,
        kind: "content" as const,
      })),
    ...newsPosts
      .filter(
        (item) =>
          item.kind === "report" &&
          item.status === "published" &&
          new Date(item.updatedAt).getTime() >= cutoff,
      )
      .slice(0, 6)
      .map((item) => ({
        id: `rep-${item.id}`,
        title: `Programme report published: ${String(item.title ?? "Report")}`,
        href: "/admin/content/reports",
        createdAt: item.updatedAt,
        kind: "content" as const,
      })),
  ];

  const enriched: StaffNotificationItem[] = raw
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .map((item) => {
      const readAt = readMap.get(item.id) ?? null;
      return {
        ...item,
        when: relativeLabel(item.createdAt),
        isRead: Boolean(readAt),
        readAt,
      };
    });

  const unreadCount = enriched.filter((item) => !item.isRead).length;
  const filtered = input.unreadOnly
    ? enriched.filter((item) => !item.isRead)
    : enriched;

  return {
    items: filtered.slice(0, limit),
    unreadCount,
    persistence,
  };
}

export async function markNotificationsRead(input: {
  userId: string;
  role: StaffRole;
  ids?: string[];
  all?: boolean;
}): Promise<{ unreadCount: number; persistence: PersistenceMode }> {
  let targetIds = Array.from(
    new Set((input.ids ?? []).map((id) => id.trim()).filter(Boolean)),
  );
  if (input.all) {
    const current = await listStaffNotifications({
      userId: input.userId,
      role: input.role,
      limit: 60,
    });
    targetIds = current.items.filter((i) => !i.isRead).map((i) => i.id);
  }

  if (targetIds.length > 0) {
    const db = getDb();
    const now = new Date();
    if (!db) {
      let map = memoryStore().reads.get(input.userId);
      if (!map) {
        map = new Map();
        memoryStore().reads.set(input.userId, map);
      }
      for (const id of targetIds) {
        if (!map.has(id)) map.set(id, now.toISOString());
      }
    } else {
      await db
        .insert(adminNotificationReads)
        .values(
          targetIds.map((id) => ({
            userId: input.userId,
            notificationKey: id,
            readAt: now,
          })),
        )
        .onConflictDoNothing();
    }
  }

  const next = await listStaffNotifications({
    userId: input.userId,
    role: input.role,
    limit: 60,
  });
  return { unreadCount: next.unreadCount, persistence: next.persistence };
}
