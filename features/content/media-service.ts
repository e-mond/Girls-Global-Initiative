import { mkdir, writeFile, unlink } from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { mediaAssets } from "@/db/schema";
import {
  cloudinaryConfigured,
  uploadImageToCloudinary,
} from "@/lib/cloudinary";
import { normalizeMediaFolder } from "@/features/content/media-folders";

export {
  MEDIA_FOLDERS,
  normalizeMediaFolder,
  type MediaFolder,
} from "@/features/content/media-folders";

export type MediaRecord = {
  id: string;
  filename: string;
  storageKey: string;
  mimeType: string;
  byteSize: number;
  altText: string;
  url: string;
  uploadedById: string | null;
  createdAt: string;
};

export const SAFE_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_MIME = SAFE_IMAGE_MIME_TYPES;

const MAX_BYTES = 5 * 1024 * 1024;

/** Inspect magic bytes so disguised HTML/SVG/scripts cannot be uploaded as images. */
export function detectImageMimeType(bytes: Buffer): string | null {
  if (bytes.byteLength < 12) return null;
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  // GIF: GIF87a / GIF89a
  const gifHeader = bytes.subarray(0, 6).toString("ascii");
  if (gifHeader === "GIF87a" || gifHeader === "GIF89a") {
    return "image/gif";
  }
  // WebP: RIFF....WEBP
  if (
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export function resolveSafeMediaPath(storageKey: string): string | null {
  if (!storageKey || storageKey.includes("\0")) {
    return null;
  }
  const root = path.resolve(localStorageRoot());
  const resolved = path.resolve(root, storageKey);
  if (!resolved.startsWith(root + path.sep)) {
    return null;
  }
  return resolved;
}

const globalMedia = globalThis as typeof globalThis & {
  __ggiMediaStore?: MediaRecord[];
};

function memoryMedia(): MediaRecord[] {
  if (!globalMedia.__ggiMediaStore) {
    globalMedia.__ggiMediaStore = [];
  }
  return globalMedia.__ggiMediaStore;
}

function localStorageRoot() {
  return path.join(process.cwd(), "storage", "media");
}

export function isAllowedImage(mimeType: string, byteSize: number): string | null {
  if (!ALLOWED_MIME.has(mimeType)) {
    return "Only JPEG, PNG, WebP or GIF images are allowed.";
  }
  if (byteSize > MAX_BYTES) {
    return "Images must be 5MB or smaller.";
  }
  return null;
}

export async function listMedia(): Promise<MediaRecord[]> {
  const db = getDb();
  if (!db) {
    return [...memoryMedia()];
  }

  const rows = await db.select().from(mediaAssets);
  return rows.map((row) => ({
    id: row.id,
    filename: row.filename,
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    altText: row.altText,
    url: row.url,
    uploadedById: row.uploadedById,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function saveMediaUpload(input: {
  filename: string;
  mimeType: string;
  bytes: Buffer;
  altText: string;
  uploadedById: string | null;
  folder?: string | null;
}): Promise<MediaRecord> {
  const validationError = isAllowedImage(input.mimeType, input.bytes.byteLength);
  if (validationError) {
    throw new Error(validationError);
  }
  const detectedMime = detectImageMimeType(input.bytes);
  if (!detectedMime || !ALLOWED_MIME.has(detectedMime)) {
    throw new Error("File contents do not match a supported JPEG, PNG, WebP or GIF image.");
  }
  const effectiveMime = detectedMime;

  const id = randomUUID();
  const now = new Date();
  let storageKey: string;
  let url: string;
  const folder = normalizeMediaFolder(input.folder);

  if (cloudinaryConfigured()) {
    const uploaded = await uploadImageToCloudinary({
      bytes: input.bytes,
      filename: input.filename,
      mimeType: effectiveMime,
      folder,
    });
    storageKey = uploaded.storageKey;
    url = uploaded.url;
  } else {
    const ext = extensionFor(effectiveMime);
    storageKey = `${id}.${ext}`;
    const root = localStorageRoot();
    await mkdir(root, { recursive: true });
    await writeFile(path.join(root, storageKey), input.bytes);
    // Public route so gallery/news/events can display without an admin session.
    url = `/api/media/${id}/file`;
  }

  const record: MediaRecord = {
    id,
    filename: input.filename,
    storageKey,
    mimeType: effectiveMime,
    byteSize: input.bytes.byteLength,
    altText: input.altText.trim(),
    url,
    uploadedById: input.uploadedById,
    createdAt: now.toISOString(),
  };

  const db = getDb();
  if (!db) {
    memoryMedia().unshift(record);
    return record;
  }

  await db.insert(mediaAssets).values({
    id,
    filename: record.filename,
    storageKey: record.storageKey,
    mimeType: record.mimeType,
    byteSize: record.byteSize,
    altText: record.altText,
    url: record.url,
    uploadedById: input.uploadedById,
  });

  return record;
}

export async function getMedia(id: string): Promise<MediaRecord | null> {
  const db = getDb();
  if (!db) {
    return memoryMedia().find((item) => item.id === id) ?? null;
  }

  const [row] = await db
    .select()
    .from(mediaAssets)
    .where(eq(mediaAssets.id, id))
    .limit(1);

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    filename: row.filename,
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    altText: row.altText,
    url: row.url,
    uploadedById: row.uploadedById,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function deleteMedia(id: string): Promise<boolean> {
  const existing = await getMedia(id);
  if (!existing) {
    return false;
  }

  // Local-disk cleanup only; Cloudinary assets are left in place for audit trail.
  if (!existing.url.startsWith("http")) {
    try {
      await unlink(path.join(localStorageRoot(), existing.storageKey));
    } catch {
      // File may already be missing in offline resets.
    }
  }

  const db = getDb();
  if (!db) {
    globalMedia.__ggiMediaStore = memoryMedia().filter((item) => item.id !== id);
    return true;
  }

  await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
  return true;
}

function extensionFor(mimeType: string): string {
  switch (mimeType) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    default:
      return "jpg";
  }
}
