import { NextResponse } from "next/server";
import { listStaffNotifications } from "@/features/admin/notifications-service";
import { requireAdminSession } from "@/features/governance/require-admin";

export async function GET(request: Request) {
  const access = await requireAdminSession();
  if (!access.ok) {
    return NextResponse.json(
      { error: { message: access.message } },
      { status: access.status },
    );
  }

  const { searchParams } = new URL(request.url);
  const unreadOnly = searchParams.get("filter") === "unread";
  const limitRaw = Number(searchParams.get("limit") ?? "30");
  const limit = Number.isFinite(limitRaw) ? limitRaw : 30;

  try {
    const result = await listStaffNotifications({
      userId: access.user.id,
      role: access.user.role,
      limit,
      unreadOnly,
    });
    return NextResponse.json({ data: result });
  } catch {
    return NextResponse.json(
      { error: { message: "Could not load notifications." } },
      { status: 500 },
    );
  }
}
