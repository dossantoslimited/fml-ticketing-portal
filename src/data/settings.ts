import "server-only";
import { requireStaff } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import type { StaffRole } from "@/domain/auth-policy";

export interface MyProfile {
  fullName: string;
  email: string;
  phone: string;
  role: StaffRole;
  /** When Microsoft Authenticator was set up, if known. */
  authenticatorSince?: string;
}

/** The signed-in person's own profile, for Settings → General and Password and verification. */
export async function getMyProfile(): Promise<MyProfile> {
  const me = await requireStaff("settings");
  const supabase = await createUserClient();
  const [{ data: claims }, { data: row }, { data: factors }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.from("staff_profiles").select("phone").eq("user_id", me.userId).maybeSingle(),
    supabase.auth.mfa.listFactors(),
  ]);
  const totp = factors?.totp?.find((f) => f.status === "verified");
  return {
    fullName: me.fullName,
    email: typeof claims?.claims.email === "string" ? claims.claims.email : "",
    phone: typeof row?.phone === "string" ? row.phone : "",
    role: me.role,
    authenticatorSince: totp?.created_at,
  };
}
