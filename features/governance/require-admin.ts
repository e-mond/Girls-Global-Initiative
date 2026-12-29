import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { getStaffSession } from "@/features/governance/session";
import {
  canAccessAdmin,
  type StaffRole,
} from "@/features/governance/rbac";

export type AdminSessionUser = {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
};

export async function requireAdminSession(): Promise<
  | { ok: true; user: AdminSessionUser }
  | { ok: false; status: 401 | 403; message: string }
> {
  const session = await getStaffSession();
  const user = session?.user;

  if (!user?.id || !user.email || !user.role) {
    return { ok: false, status: 401, message: "Sign in required." };
  }

  let effectiveRole: StaffRole = user.role;
  let effectiveName = user.name;
  let effectiveEmail = user.email;

  const db = getDb();
  if (db) {
    const [row] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(eq(users.id, user.id))
      .limit(1);

    if (!row || row.status !== "active") {
      return { ok: false, status: 401, message: "Sign in required." };
    }
    effectiveRole = row.role;
    effectiveName = row.name;
    effectiveEmail = row.email;
  }

  if (!canAccessAdmin(effectiveRole)) {
    return { ok: false, status: 403, message: "You do not have access." };
  }

  return {
    ok: true,
    user: {
      id: user.id,
      email: effectiveEmail,
      name: effectiveName,
      role: effectiveRole,
    },
  };
}

export async function requireAdministratorSession(): Promise<
  | { ok: true; user: AdminSessionUser }
  | { ok: false; status: 401 | 403; message: string }
> {
  const access = await requireAdminSession();
  if (!access.ok) return access;
  if (access.user.role !== "administrator") {
    return {
      ok: false,
      status: 403,
      message: "Administrator access required.",
    };
  }
  return access;
}
