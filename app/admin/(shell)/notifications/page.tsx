"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Check, CheckCheck } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { Button } from "@/components/ui/button";
import { readJsonResponse } from "@/lib/safe-json";
import { cn } from "@/lib/utils";

type NotificationItem = {
  id: string;
  title: string;
  href: string;
  when: string;
  kind: string;
  isRead: boolean;
};

type Preferences = {
  submissions: boolean;
  donations: boolean;
  newsletter: boolean;
  content: boolean;
  account: boolean;
};

const PREF_LABELS: { key: keyof Preferences; label: string; hint: string }[] = [
  {
    key: "submissions",
    label: "Submissions",
    hint: "New volunteer, partnership, and contact enquiries.",
  },
  {
    key: "donations",
    label: "Donations",
    hint: "Paystack confirmations and direct transfers awaiting verification.",
  },
  {
    key: "newsletter",
    label: "Newsletter",
    hint: "Confirmed subscriber sign-ups.",
  },
  {
    key: "content",
    label: "Events & Reports",
    hint: "Published reports and event status updates.",
  },
  {
    key: "account",
    label: "Account & Security",
    hint: "Staff invitations, role changes, and account status updates (Administrators).",
  },
];

export default function AdminNotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [prefs, setPrefs] = useState<Preferences>({
    submissions: true,
    donations: true,
    newsletter: true,
    content: true,
    account: true,
  });
  const [loading, setLoading] = useState(true);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [updatingRead, setUpdatingRead] = useState(false);
  const [degraded, setDegraded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [notifRes, prefRes] = await Promise.all([
        fetch(`/api/admin/notifications?limit=50&filter=${filter}`),
        fetch("/api/admin/notifications/preferences"),
      ]);
      const notifJson = await readJsonResponse<{
        data?: {
          items?: NotificationItem[];
          unreadCount?: number;
          persistence?: string;
        };
        error?: { message?: string };
      }>(notifRes, "Could not load notifications.");
      if (!notifRes.ok) {
        throw new Error(
          notifJson?.error?.message ?? "Could not load notifications.",
        );
      }
      setItems(notifJson.data?.items ?? []);
      setUnreadCount(notifJson.data?.unreadCount ?? 0);

      const prefJson = await readJsonResponse<{
        data?: { preferences?: Preferences; persistence?: string };
        error?: { message?: string };
      }>(prefRes, "Could not load notification preferences.");
      if (!prefRes.ok) {
        throw new Error(
          prefJson?.error?.message ?? "Could not load notification preferences.",
        );
      }
      if (prefJson.data?.preferences) {
        setPrefs(prefJson.data.preferences);
      }
      setDegraded(
        notifJson.data?.persistence === "degraded" ||
          prefJson.data?.persistence === "degraded",
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load notifications.",
      );
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  async function markRead(ids: string[]) {
    setUpdatingRead(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!response.ok) throw new Error("Could not mark notification as read.");
      await load();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not mark notification as read.",
      );
    } finally {
      setUpdatingRead(false);
    }
  }

  async function markAllRead() {
    setUpdatingRead(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      if (!response.ok) throw new Error("Could not mark all as read.");
      setNotice("All notifications marked as read.");
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not mark all as read.",
      );
    } finally {
      setUpdatingRead(false);
    }
  }

  async function togglePref(key: keyof Preferences) {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    setSavingPrefs(true);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch("/api/admin/notifications/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!response.ok) {
        throw new Error("Could not save notification preferences.");
      }
      setNotice("Notification preferences saved.");
      await load();
    } catch (err) {
      setPrefs(prefs);
      setError(
        err instanceof Error
          ? err.message
          : "Could not save notification preferences.",
      );
    } finally {
      setSavingPrefs(false);
    }
  }

  return (
    <section className="space-y-6">
      <AdminPageHeader
        eyebrow="Workspace"
        title="Notifications"
        description="Operational alerts and personal notification preferences. Read state is saved to your staff account."
        actions={
          unreadCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              disabled={updatingRead}
              onClick={() => void markAllRead()}
            >
              <CheckCheck className="mr-1.5 h-4 w-4" aria-hidden />
              Mark all read ({unreadCount})
            </Button>
          ) : undefined
        }
      />

      {degraded ? (
        <p
          className="rounded-xl border border-brand-magenta/30 bg-brand-magenta/10 px-4 py-2.5 text-sm text-brand-magenta"
          role="status"
        >
          Notification persistence is currently degraded. Changes may not be
          saved to the database until connectivity or pending migrations are
          restored.
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-brand-magenta" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="text-sm text-state-success" role="status">
          {notice}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_0.9fr]">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={filter === "all" ? "secondary" : "outline"}
              onClick={() => setFilter("all")}
            >
              All
            </Button>
            <Button
              type="button"
              size="sm"
              variant={filter === "unread" ? "secondary" : "outline"}
              onClick={() => setFilter("unread")}
            >
              Unread ({unreadCount})
            </Button>
          </div>

          {loading ? (
            <p className="text-sm text-text-muted">Loading notifications…</p>
          ) : items.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border-default bg-bg-surface p-8 text-sm text-text-muted">
              {filter === "unread"
                ? "No unread notifications."
                : "No notifications match your active preferences."}
            </p>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "flex flex-col gap-3 rounded-2xl border border-border-default bg-bg-surface p-4 sm:flex-row sm:items-center sm:justify-between",
                    !item.isRead && "border-brand-sky/40 bg-blob-sky/15",
                  )}
                >
                  <Link
                    href={item.href}
                    className="min-w-0 flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
                  >
                    <div className="flex items-center gap-2">
                      {!item.isRead ? (
                        <span
                          aria-hidden
                          className="h-2 w-2 shrink-0 rounded-full bg-brand-magenta"
                        />
                      ) : null}
                      <p
                        className={cn(
                          "text-sm",
                          item.isRead
                            ? "font-normal text-text-muted"
                            : "font-semibold text-brand-navy",
                        )}
                      >
                        {item.title}
                      </p>
                    </div>
                    <p className="mt-1 text-xs text-text-muted">
                      {item.kind} · {item.when}
                    </p>
                  </Link>
                  {!item.isRead ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={updatingRead}
                      onClick={() => void markRead([item.id])}
                    >
                      <Check className="mr-1 h-3.5 w-3.5" aria-hidden />
                      Mark read
                    </Button>
                  ) : (
                    <span className="text-xs text-text-muted">Read</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="h-fit rounded-2xl border border-border-default bg-bg-surface p-5">
          <h2 className="font-display text-lg font-bold text-brand-navy">
            Notification preferences
          </h2>
          <p className="mt-1 text-xs text-text-muted">
            Choose which operational categories appear in your in-app feed.
          </p>
          <ul className="mt-4 space-y-3">
            {PREF_LABELS.map((pref) => (
              <li
                key={pref.key}
                className="flex items-start justify-between gap-3 rounded-xl border border-border-default p-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-brand-navy">
                    {pref.label}
                  </p>
                  <p className="mt-0.5 text-xs text-text-muted">{pref.hint}</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs[pref.key]}
                  disabled={savingPrefs}
                  aria-label={`Enable ${pref.label} notifications`}
                  onChange={() => void togglePref(pref.key)}
                  className="mt-1 h-5 w-5 shrink-0 accent-brand-magenta"
                />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
