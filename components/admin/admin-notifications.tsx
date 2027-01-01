"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Bell, Check, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFocusTrap } from "@/hooks/use-focus-trap";
import { readJsonResponse } from "@/lib/safe-json";
import { cn } from "@/lib/utils";

type NotificationItem = {
  id: string;
  title: string;
  href: string;
  when: string;
  isRead: boolean;
};

/** Topbar notifications panel backed by persistent staff read state and polling. */
export function AdminNotifications() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [degraded, setDegraded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useFocusTrap(open, rootRef, buttonRef);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/notifications?limit=15");
      const json = await readJsonResponse<{
        data?: {
          items?: NotificationItem[];
          unreadCount?: number;
          persistence?: string;
        };
        error?: { message?: string };
      }>(response, "Could not load notifications.");
      if (!response.ok) {
        throw new Error(
          json?.error?.message ?? "Could not load notifications.",
        );
      }
      setItems(json.data?.items ?? []);
      setUnreadCount(json.data?.unreadCount ?? 0);
      setDegraded(json.data?.persistence === "degraded");
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error ? err.message : "Could not load notifications.",
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void load();
    });
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void load(true);
      }
    }, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [open, load]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function markRead(ids: string[]) {
    setUpdating(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const json = await readJsonResponse<{
        data?: { unreadCount?: number };
        error?: { message?: string };
      }>(response, "Could not update notification status.");
      if (!response.ok) {
        throw new Error(
          json?.error?.message ?? "Could not update notification status.",
        );
      }
      setItems((prev) =>
        prev.map((item) =>
          ids.includes(item.id) ? { ...item, isRead: true } : item,
        ),
      );
      if (typeof json.data?.unreadCount === "number") {
        setUnreadCount(json.data.unreadCount);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update notification status.",
      );
    } finally {
      setUpdating(false);
    }
  }

  async function markAllRead() {
    setUpdating(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      const json = await readJsonResponse<{
        error?: { message?: string };
      }>(response, "Could not update notification status.");
      if (!response.ok) {
        throw new Error(
          json?.error?.message ?? "Could not update notification status.",
        );
      }
      setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update notification status.",
      );
    } finally {
      setUpdating(false);
    }
  }

  const ariaLabel =
    unreadCount > 0
      ? `Notifications — ${unreadCount} unread`
      : "Notifications";

  return (
    <div className="relative" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={cn(
          "relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border-default bg-bg-base text-brand-navy hover:bg-bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky",
          open && "border-brand-sky/40",
        )}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        aria-label={ariaLabel}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell className="h-4 w-4" aria-hidden />
        {unreadCount > 0 ? (
          <span
            aria-hidden
            className="absolute -right-1 -top-1 inline-flex min-w-[1.125rem] items-center justify-center rounded-full bg-brand-magenta px-1 text-[10px] font-bold leading-4 text-white"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
          className="fixed inset-x-3 top-16 z-40 rounded-2xl border border-border-default bg-bg-surface p-3 shadow-md sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border-default px-2 pb-2">
            <p className="text-xs font-bold uppercase tracking-wide text-text-muted">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ""}
            </p>
            {unreadCount > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={updating}
                className="h-8 gap-1 px-2 text-xs"
                onClick={() => void markAllRead()}
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden />
                Mark all read
              </Button>
            ) : null}
          </div>
          {degraded ? (
            <p
              className="mt-2 rounded-lg bg-brand-magenta/10 px-2.5 py-1.5 text-xs text-brand-magenta"
              role="status"
            >
              Read state could not be synced with the database right now.
            </p>
          ) : null}
          {loading ? (
            <p className="px-2 py-4 text-sm text-text-muted">Loading…</p>
          ) : error ? (
            <p className="px-2 py-4 text-sm text-brand-magenta" role="alert">
              {error}
            </p>
          ) : items.length === 0 ? (
            <p className="px-2 py-6 text-sm text-text-muted">
              You&apos;re all caught up.
            </p>
          ) : (
            <ul className="mt-1 max-h-80 space-y-1 overflow-y-auto">
              {items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "flex items-start gap-1 rounded-xl transition hover:bg-bg-base",
                    !item.isRead && "bg-blob-sky/20",
                  )}
                >
                  <Link
                    href={item.href}
                    className="min-w-0 flex-1 px-3 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
                    onClick={() => {
                      if (!item.isRead) void markRead([item.id]);
                      setOpen(false);
                    }}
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
                    <p className="mt-0.5 text-xs text-text-muted">{item.when}</p>
                  </Link>
                  {!item.isRead ? (
                    <button
                      type="button"
                      disabled={updating}
                      className="mr-2 mt-2 inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs text-text-muted hover:bg-bg-surface hover:text-brand-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-sky"
                      aria-label={`Mark notification as read: ${item.title}`}
                      onClick={() => void markRead([item.id])}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden />
                      Read
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 border-t border-border-default pt-2 text-center">
            <Link
              href="/admin/notifications"
              className="inline-flex min-h-9 items-center justify-center rounded-lg px-3 text-xs font-semibold text-brand-sky hover:underline"
              onClick={() => setOpen(false)}
            >
              View history &amp; preferences
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
