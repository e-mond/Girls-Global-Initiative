import { NextResponse } from "next/server";
import {
  getNotificationPreferences,
  notificationPreferencesSchema,
  updateNotificationPreferences,
} from "@/features/admin/notifications-service";
import { requireAdminSession } from "@/features/governance/require-admin";

export async function GET() {
  const access = await requireAdminSession();
  if (!access.ok) {
    return NextResponse.json(
      { error: { message: access.message } },
      { status: access.status },
    );
  }

  try {
    const preferences = await getNotificationPreferences(access.user.id);
    return NextResponse.json({ data: { preferences } });
  } catch {
    return NextResponse.json(
      { error: { message: "Could not load preferences." } },
      { status: 500 },
    );
  }
}

export async function PUT(request: Request) {
  const access = await requireAdminSession();
  if (!access.ok) {
    return NextResponse.json(
      { error: { message: access.message } },
      { status: access.status },
    );
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json(
      { error: { message: "Invalid request." } },
      { status: 400 },
    );
  }

  const parsed = notificationPreferencesSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { message: "Invalid notification preferences." } },
      { status: 400 },
    );
  }

  try {
    const preferences = await updateNotificationPreferences(
      access.user.id,
      parsed.data,
    );
    return NextResponse.json({ data: { preferences } });
  } catch {
    return NextResponse.json(
      { error: { message: "Could not save preferences." } },
      { status: 500 },
    );
  }
}
