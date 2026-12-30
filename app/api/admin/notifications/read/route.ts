import { NextResponse } from "next/server";
import { z } from "zod";
import { markNotificationsRead } from "@/features/admin/notifications-service";
import { requireAdminSession } from "@/features/governance/require-admin";

const bodySchema = z.object({
  ids: z.array(z.string().min(1).max(160)).max(60).optional(),
  all: z.boolean().optional(),
});

export async function POST(request: Request) {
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

  const parsed = bodySchema.safeParse(json);
  if (!parsed.success || (!parsed.data.all && !parsed.data.ids?.length)) {
    return NextResponse.json(
      { error: { message: "Provide notification ids or all: true." } },
      { status: 400 },
    );
  }

  try {
    const result = await markNotificationsRead({
      userId: access.user.id,
      role: access.user.role,
      ids: parsed.data.ids,
      all: parsed.data.all,
    });
    return NextResponse.json({ data: result });
  } catch {
    return NextResponse.json(
      { error: { message: "Could not update notification status." } },
      { status: 500 },
    );
  }
}
