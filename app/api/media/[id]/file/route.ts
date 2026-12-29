import { readFile } from "fs/promises";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getMedia,
  resolveSafeMediaPath,
  SAFE_IMAGE_MIME_TYPES,
} from "@/features/content/media-service";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/**
 * Public image serve for locally stored media (dev / non-Cloudinary).
 * Prefer Cloudinary HTTPS URLs in production so Workers never stream binaries.
 */
export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json(
      { error: { message: "Invalid media id." } },
      { status: 400 },
    );
  }

  const media = await getMedia(id);
  if (!media) {
    return NextResponse.json(
      { error: { message: "Media not found." } },
      { status: 404 },
    );
  }

  if (media.url.startsWith("http")) {
    return NextResponse.redirect(media.url, 302);
  }

  const filePath = resolveSafeMediaPath(media.storageKey);
  if (!filePath || !SAFE_IMAGE_MIME_TYPES.has(media.mimeType)) {
    return NextResponse.json(
      { error: { message: "Media file is unavailable." } },
      { status: 404 },
    );
  }

  try {
    const bytes = await readFile(filePath);
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": media.mimeType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return NextResponse.json(
      { error: { message: "Media file is unavailable." } },
      { status: 404 },
    );
  }
}
