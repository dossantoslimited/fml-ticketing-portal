import "server-only";
import { z } from "zod";
import { staffStatus } from "@/domain/staff";
import { requireStaff } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { lockKey } from "@/server/auth/lockout";
import type { StaffList, StaffRow } from "./staff-views";

const profileRow = z.object({
  user_id: z.uuid(),
  full_name: z.string(),
  role: z.enum(["staff_admin", "staff", "it"]),
  active: z.boolean(),
  must_change_password: z.boolean(),
});

/** One staff account as the server needs it for checks: profile and email. */
export interface StaffAccount {
  id: string;
  name: string;
  email: string;
  role: z.infer<typeof profileRow>["role"];
  active: boolean;
  mustChangePassword: boolean;
}

// The end of a lock for this key, or null. Locks are kept by the sign-in rules (lock-store.ts).
async function lockEnd(admin: ReturnType<typeof createAdminClient>, key: string): Promise<string | null> {
  const { data } = await admin.rpc("sign_in_lock", { p_email_hash: key });
  return typeof data === "string" ? data : null;
}

/**
 * Every staff account with its email and last sign-in. Emails live in Supabase's sign-in records,
 * which only the server's secret key can read, so this runs on the server after the role check.
 */
export async function loadStaffAccounts(): Promise<{ accounts: StaffAccount[]; lastSignIn: Map<string, string | null> }> {
  const admin = createAdminClient();
  const [{ data: rows, error }, users] = await Promise.all([
    admin.from("staff_profiles").select("user_id, full_name, role, active, must_change_password").order("full_name"),
    admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  if (error) throw new Error(`staff_profiles read failed: ${error.code}`);
  if (users.error) throw new Error(`listUsers failed: ${users.error.code ?? users.error.status}`);
  const byId = new Map(users.data.users.map((u) => [u.id, u]));
  const accounts: StaffAccount[] = [];
  const lastSignIn = new Map<string, string | null>();
  for (const raw of rows ?? []) {
    const p = profileRow.safeParse(raw);
    if (!p.success) continue;
    const user = byId.get(p.data.user_id);
    accounts.push({
      id: p.data.user_id,
      name: p.data.full_name,
      email: user?.email ?? "",
      role: p.data.role,
      active: p.data.active,
      mustChangePassword: p.data.must_change_password,
    });
    lastSignIn.set(p.data.user_id, user?.last_sign_in_at ?? null);
  }
  return { accounts, lastSignIn };
}

/** The Staff and access list. Only Staff Admins and IT get here. */
export async function listStaff(): Promise<StaffList> {
  const me = await requireStaff("staff_accounts");
  const admin = createAdminClient();
  const { accounts, lastSignIn } = await loadStaffAccounts();
  const now = new Date();

  const rows: StaffRow[] = await Promise.all(
    accounts.map(async (a) => {
      // Locked after wrong passwords (by email) or wrong codes (by account).
      const [byEmail, byCode] = await Promise.all([a.email ? lockEnd(admin, lockKey("email", a.email)) : null, lockEnd(admin, lockKey("second-step", a.id))]);
      const ends = [byEmail, byCode].filter((t): t is string => Boolean(t) && new Date(t as string) > now).sort();
      const lockedUntil = ends.at(-1) ?? null;
      return {
        id: a.id,
        name: a.name,
        email: a.email,
        role: a.role,
        status: staffStatus({ active: a.active, lockedUntil, mustChangePassword: a.mustChangePassword }, now),
        lockedUntil,
        lastSignIn: lastSignIn.get(a.id) ?? null,
        isMe: a.id === me.userId,
      };
    }),
  );
  return { rows, activeAdmins: accounts.filter((a) => a.active && a.role === "staff_admin").length };
}
