"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Button } from "@/components/ui/button";
import { readJsonResponse } from "@/lib/safe-json";

type Item = {
  id: string;
  reference: string;
  status: string;
  statusLabel: string;
  method: string;
  methodLabel: string;
  frequencyLabel: string;
  amountMinor: number;
  currency: string;
  donorName: string | null;
  donorEmail: string | null;
  isAnonymous: boolean;
  transferReference: string | null;
  emailSentAt: string | null;
  emailLastError: string | null;
  paidAt: string | null;
  createdAt: string;
};

export default function AdminDonationsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Item | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (status) params.set("status", status);
    try {
      const response = await fetch(`/api/admin/donations?${params}`);
      const json = await readJsonResponse<{
        data?: { items?: Item[] };
        error?: { message?: string };
      }>(response, "Could not load donations.");
      if (!response.ok) {
        throw new Error(json?.error?.message ?? "Could not load donations.");
      }
      setItems(json.data?.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load donations.");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [q, status]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  async function runAction(
    id: string,
    action: "verify" | "reject" | "resend_email",
  ) {
    setActionPending(id + action);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/donations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      const json = await readJsonResponse<{ error?: { message?: string } }>(
        response,
        "Action failed.",
      );
      if (!response.ok) {
        throw new Error(json?.error?.message ?? "Action failed.");
      }
      setRejectTarget(null);
      setNotice(
        action === "verify"
          ? "Direct transfer verified."
          : action === "reject"
            ? "Direct transfer rejected."
            : "Confirmation email resent.",
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setActionPending(null);
    }
  }

  async function exportCsv() {
    setExporting(true);
    setError(null);
    try {
      const params = new URLSearchParams({ format: "csv" });
      if (q.trim()) params.set("q", q.trim());
      if (status) params.set("status", status);
      const response = await fetch(`/api/admin/donations?${params}`);
      if (!response.ok) {
        const json = await readJsonResponse<{ error?: { message?: string } }>(
          response,
          "Could not export donations.",
        );
        throw new Error(json?.error?.message ?? "Could not export donations.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "donations.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not export donations.",
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="space-y-6">
      <AdminPageHeader
        eyebrow="Manage"
        title="Donations"
        description="Paystack records and direct-transfer notifications. No card data is stored. Email failure never reverses a successful payment."
        actions={
          <Button
            type="button"
            variant="outline"
            disabled={exporting}
            onClick={() => void exportCsv()}
          >
            {exporting ? "Exporting…" : "Export CSV"}
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search reference, name or email"
          className="h-11 flex-1 rounded-xl border border-border-default bg-bg-surface px-3 text-sm outline-none focus:border-brand-sky"
          aria-label="Search donations"
        />
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="h-11 rounded-xl border border-border-default bg-bg-surface px-3 text-sm"
          aria-label="Filter donations by status"
        >
          <option value="">All statuses</option>
          <option value="success">Success</option>
          <option value="pending_verification">Pending verification</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
          <option value="rejected">Rejected</option>
        </select>
        <Button type="button" variant="outline" onClick={() => void load()}>
          Refresh
        </Button>
      </div>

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

      {loading ? (
        <p className="text-sm text-text-muted">Loading donations…</p>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border-default bg-bg-surface p-8 text-sm text-text-muted">
          No donation records yet.
        </p>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-2xl border border-border-default bg-bg-surface p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-display text-lg font-bold text-brand-navy">
                    {item.currency} {(item.amountMinor / 100).toFixed(2)}
                  </p>
                  <p className="mt-1 text-sm text-text-muted">
                    {item.statusLabel} · {item.methodLabel} ·{" "}
                    {item.frequencyLabel}
                  </p>
                  <p className="mt-1 text-sm text-text-muted">
                    {item.isAnonymous
                      ? "Anonymous donor"
                      : item.donorName || item.donorEmail
                        ? `${item.donorName ?? ""}${item.donorName && item.donorEmail ? " · " : ""}${item.donorEmail ?? ""}`
                        : "Donor details not provided"}
                  </p>
                  <p className="mt-1 text-xs text-text-muted">
                    Email:{" "}
                    {item.emailSentAt
                      ? `Sent ${new Date(item.emailSentAt).toLocaleString()}`
                      : item.emailLastError
                        ? `Failed — ${item.emailLastError}`
                        : "Not sent"}
                  </p>
                  {item.transferReference ? (
                    <p className="mt-1 text-xs text-text-muted">
                      Transfer ref: {item.transferReference}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-2 text-right">
                  <p className="text-xs text-text-muted">
                    {item.reference}
                    <br />
                    {new Date(item.paidAt ?? item.createdAt).toLocaleString()}
                  </p>
                  <div className="flex flex-wrap justify-end gap-2">
                    {item.status === "pending_verification" ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          disabled={Boolean(actionPending)}
                          onClick={() => void runAction(item.id, "verify")}
                        >
                          Verify
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={Boolean(actionPending)}
                          onClick={() => setRejectTarget(item)}
                        >
                          Reject
                        </Button>
                      </>
                    ) : null}
                    {item.status === "success" && item.donorEmail ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={Boolean(actionPending)}
                        onClick={() => void runAction(item.id, "resend_email")}
                      >
                        Resend confirmation
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title="Reject direct transfer?"
        description={
          rejectTarget
            ? `Mark ${rejectTarget.reference} (${rejectTarget.currency} ${(rejectTarget.amountMinor / 100).toFixed(2)}) as rejected?`
            : ""
        }
        confirmLabel="Reject transfer"
        busy={Boolean(actionPending)}
        onCancel={() => setRejectTarget(null)}
        onConfirm={() => {
          if (rejectTarget) void runAction(rejectTarget.id, "reject");
        }}
      />
    </section>
  );
}
