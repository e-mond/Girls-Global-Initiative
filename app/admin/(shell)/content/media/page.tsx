"use client";

import Image from "next/image";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  MEDIA_FOLDERS,
  type MediaFolder,
} from "@/features/content/media-folders";
import { readJsonResponse } from "@/lib/safe-json";

type MediaItem = {
  id: string;
  filename: string;
  altText: string;
  url: string;
  mimeType: string;
  byteSize: number;
};

export default function AdminMediaPage() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [altText, setAltText] = useState("");
  const [folder, setFolder] = useState<MediaFolder>("ggi");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/media");
      const json = await readJsonResponse<{
        data?: { items?: MediaItem[] };
        error?: { message?: string };
      }>(response, "Could not load media.");
      if (!response.ok) {
        throw new Error(json?.error?.message ?? "Could not load media.");
      }
      setItems(json.data?.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load media.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, [load]);

  useEffect(() => {
    if (!file) {
      let cancelled = false;
      void Promise.resolve().then(() => {
        if (!cancelled) setPreviewUrl(null);
      });
      return () => {
        cancelled = true;
      };
    }
    const url = URL.createObjectURL(file);
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) setPreviewUrl(url);
    });
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(
      (item) =>
        item.filename.toLowerCase().includes(needle) ||
        item.altText.toLowerCase().includes(needle),
    );
  }, [items, q]);

  async function onUpload(event: FormEvent) {
    event.preventDefault();
    if (!file) {
      setError("Please choose an image to upload.");
      return;
    }
    setSaving(true);
    setError(null);
    setSuccess(null);
    const body = new FormData();
    body.append("file", file);
    body.append("altText", altText);
    body.append("folder", folder);
    try {
      const response = await fetch("/api/admin/media", {
        method: "POST",
        body,
      });
      const json = await readJsonResponse<{ error?: { message?: string } }>(
        response,
        "Upload failed.",
      );
      if (!response.ok) {
        throw new Error(json?.error?.message ?? "Upload failed.");
      }
      setFile(null);
      setAltText("");
      setFolder("ggi");
      setSuccess("Media uploaded successfully.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setSuccess(null);
    try {
      const response = await fetch(
        `/api/admin/media?id=${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" },
      );
      const json = await readJsonResponse<{ error?: { message?: string } }>(
        response,
        "Could not delete media.",
      );
      if (!response.ok) {
        setError(json?.error?.message ?? "Could not delete media.");
        return;
      }
      setDeleteTarget(null);
      setSuccess("Media deleted.");
      await load();
    } finally {
      setDeleting(false);
    }
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setSuccess("Media URL copied to clipboard.");
    } catch {
      setError("Could not copy URL automatically.");
    }
  }

  return (
    <section className="space-y-6">
      <AdminPageHeader
        eyebrow="Manage"
        title="Media"
        description="Upload and manage images used across team, gallery and advocacy content. Alt text is required."
      />

      <form
        onSubmit={onUpload}
        className="space-y-4 rounded-2xl border border-border-default bg-bg-surface p-5"
      >
        <p className="text-sm font-semibold text-brand-navy">Upload media</p>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-brand-navy">Image file</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="block w-full text-sm text-text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-brand-sky/15 file:px-3 file:py-2 file:text-sm file:font-medium file:text-brand-navy"
          />
        </label>
        {previewUrl ? (
          <div className="overflow-hidden rounded-xl border border-border-default bg-bg-base">
            <div className="relative aspect-video max-h-64 w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Selected file preview"
                className="h-full w-full object-contain"
              />
            </div>
            <p className="truncate border-t border-border-default px-3 py-2 text-xs text-text-muted">
              {file?.name}
            </p>
          </div>
        ) : null}
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-brand-navy">Storage location</span>
          <select
            value={folder}
            onChange={(event) => setFolder(event.target.value as MediaFolder)}
            className="h-11 w-full rounded-xl border border-border-default bg-bg-base px-3 text-sm outline-none focus:border-brand-sky"
          >
            {MEDIA_FOLDERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-medium text-brand-navy">Alt text</span>
          <input
            required
            value={altText}
            onChange={(event) => setAltText(event.target.value)}
            className="h-11 w-full rounded-xl border border-border-default bg-bg-base px-3 text-sm outline-none focus:border-brand-sky"
          />
        </label>
        <Button type="submit" disabled={saving}>
          {saving ? "Uploading…" : "Upload media"}
        </Button>
      </form>

      <div>
        <label className="sr-only" htmlFor="media-search">
          Search media
        </label>
        <input
          id="media-search"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="Search by filename or alt text"
          className="h-11 w-full rounded-xl border border-border-default bg-bg-surface px-3 text-sm outline-none focus:border-brand-sky"
        />
      </div>

      {error ? (
        <p className="text-sm text-brand-magenta" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="text-sm text-brand-navy" role="status">
          {success}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-text-muted">Loading media…</p>
      ) : filtered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border-default bg-bg-surface p-8 text-sm text-text-muted">
          {items.length === 0
            ? "No media yet. Upload an image with alt text to get started."
            : "No media matches your search."}
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <li
              key={item.id}
              className="overflow-hidden rounded-2xl border border-border-default bg-bg-surface"
            >
              <div className="relative aspect-video bg-bg-base">
                <Image
                  src={item.url}
                  alt={item.altText}
                  fill
                  unoptimized
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 33vw"
                />
              </div>
              <div className="space-y-2 p-4">
                <p className="truncate text-sm font-medium text-brand-navy">
                  {item.filename}
                </p>
                <p className="line-clamp-2 text-xs text-text-muted">
                  {item.altText}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void copyUrl(item.url)}
                  >
                    Copy URL
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setDeleteTarget(item)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete media asset?"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.filename}"? Pages referencing this asset may stop displaying it.`
            : ""
        }
        confirmLabel="Delete media"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmRemove()}
      />
    </section>
  );
}
