import { readFile } from "fs/promises";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getMedia,
  resolveSafeMediaPath,
  SAFE_IMAGE_MIME_TYPES,
} from "@/features/content/media-service";
import { requireAdminSession } from "@/features/governance/require-admin";

type RouteContext = {
  params: Promise<{ id: string }>;
};

/** Serves locally stored media binaries to authenticated staff only. */
export async function GET(_request: Request, context: RouteContext) {
  const access = await requireAdminSession();
  if (!access.ok) {
    return NextResponse.json(
      { error: { message: access.message } },
      { status: access.status },
    );
  }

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
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json(
      { error: { message: "Media file is unavailable." } },
      { status: 404 },
    );
  }
}
