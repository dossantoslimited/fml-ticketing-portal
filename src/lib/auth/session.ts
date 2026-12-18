import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { z } from "zod";
import { canAccess, type Area, type StaffRole } from "@/domain/auth-policy";
import { isSupabaseConfigured } from "@/lib/env/public";
import { createUserClient } from "@/lib/supabase/server";

// The staff profile row, checked so a database change can never slip through unnoticed.
const profileSchema = z.object({
  full_name: z.string(),
  role: z.enum(["staff_admin", "staff", "it"]),
  active: z.boolean(),
  must_change_password: z.boolean(),
});

export type StaffProfile = z.infer<typeof profileSchema>;

// Where a signed-in person stands, including half-way through signing in.
export interface SignInState {
  userId: string;
  // True once the authenticator code has been entered in this session.
  verified: boolean;
  // True when the account already has an authenticator set up.
  hasAuthenticator: boolean;
  // Null when the person has a login but no staff profile.
  profile: StaffProfile | null;
}

// A fully signed-in staff member, as the screens need them.
export interface Staff {
  userId: string;
  fullName: string;
  role: StaffRole;
}

// Reads the current sign-in state once per request (cached), or null when nobody is signed in.
export const getSignInState = cache(async (): Promise<SignInState | null> => {
  // Mark this as per-request work so it never runs during the build.
  await connection();

  // Without Supabase settings nobody can be signed in; the sign-in page explains what is missing.
  if (!isSupabaseConfigured()) return null;

  // Check the session token. getClaims verifies its signature, unlike getSession.
  const supabase = await createUserClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;

  // Load the authenticator status and the staff profile at the same time.
  const [{ data: assurance }, { data: row }] = await Promise.all([
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
    supabase.from("staff_profiles").select("full_name, role, active, must_change_password").eq("user_id", claims.sub).maybeSingle(),
  ]);
  const profile = profileSchema.safeParse(row);

  return {
    userId: claims.sub,
    verified: claims.aal === "aal2",
    hasAuthenticator: assurance?.nextLevel === "aal2",
    profile: profile.success ? profile.data : null,
  };
});

// Works out which sign-in screen someone still has to pass, or null when they are done.
export function nextSignInStep(state: SignInState): string | null {
  if (!state.profile || !state.profile.active) return "/sign-in?reason=no-access";
  if (state.profile.must_change_password) return "/sign-in/new-password";
  if (!state.hasAuthenticator) return "/sign-in/setup";
  if (!state.verified) return "/sign-in/verify";
  return null;
}

// The gate for every staff page and data function: fully signed in, and the role includes the area.
export async function requireStaff(area?: Area): Promise<Staff> {
  // Not signed in at all.
  const state = await getSignInState();
  if (!state) redirect("/sign-in");

  // Signed in, but a sign-in step is still missing.
  const step = nextSignInStep(state);
  if (step || !state.profile) redirect(step ?? "/sign-in");

  // Signed in, but this role may not open this area.
  if (area && !canAccess(state.profile.role, area)) redirect("/no-access");

  return { userId: state.userId, fullName: state.profile.full_name, role: state.profile.role };
}
