"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isWorkEmail, passwordIsAcceptable } from "@/domain/auth-policy";
import { RESET_EMAIL_COOKIE, cookieOptions } from "@/lib/auth/cookies";
import { getSignInState } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env/public";
import { allowedEmailDomains } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";
import { logActivity } from "@/server/activity-log";
import type { FormState } from "../form-state";
import { endSession } from "./shared";

// Passwords: the first-sign-in change, and resetting a forgotten password by email.

// How recent the email reset link must be for the change to be allowed (30 minutes).
const RESET_LINK_WINDOW_SECONDS = 30 * 60;

// Saves a new password, either on first sign-in or after opening a reset link.
export async function setNewPassword(_previous: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  const confirm = String(form.get("confirm") ?? "");

  // Only a signed-in, active staff member can change a password here.
  const state = await getSignInState();
  if (!state?.profile?.active) redirect("/sign-in");
  const isFirstSignIn = state.profile.must_change_password;

  // Outside first sign-in, only a fresh reset link from email allows a change.
  if (!isFirstSignIn && !(await cameFromRecentResetLink())) redirect("/sign-in/forgot?expired=1");

  // Apply the same password rules the form shows, plus a matching confirmation.
  if (!passwordIsAcceptable(password, state.profile.full_name)) return { error: "Meet every requirement above to continue." };
  if (password !== confirm) return { error: "Passwords do not match. Enter the same password in both fields." };

  // Save the password. Supabase may also reject leaked or reused passwords.
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(state.userId, { password });
  if (error) return { error: "That password cannot be used. Choose a different one." };

  // Clear the "must change password" flag and record the change.
  const { error: flagError } = await admin
    .from("staff_profiles")
    .update({ must_change_password: false, updated_at: new Date().toISOString() })
    .eq("user_id", state.userId);
  if (flagError) return { error: "Your password was saved, but your account could not be updated. Try again." };
  await logActivity({ action: isFirstSignIn ? "auth.first_password_set" : "auth.password_reset", actor: state.userId });

  // First sign-in continues to authenticator set-up.
  if (isFirstSignIn) redirect("/sign-in/setup");

  // After a reset, sign out everywhere and sign in again from the start, including the code.
  await (await createUserClient()).auth.signOut({ scope: "global" });
  await endSession();
  redirect("/sign-in?reason=password-changed");
}

// True when this session was opened from an email reset link in the last 30 minutes.
async function cameFromRecentResetLink(): Promise<boolean> {
  const supabase = await createUserClient();
  const { data } = await supabase.auth.getClaims();
  const methods = (data?.claims.amr ?? []) as { method: string; timestamp: number }[];
  const now = Math.floor(Date.now() / 1000);
  return methods.some((m) => ["recovery", "otp", "magiclink"].includes(m.method) && now - m.timestamp < RESET_LINK_WINDOW_SECONDS);
}

// What the "Forgot password" form must contain.
const resetSchema = z.object({ email: z.email().max(254) });

// Sends a reset link. The reply is the same whether or not the account exists.
export async function requestReset(_previous: FormState, form: FormData): Promise<FormState> {
  // Check the email looks like an email.
  const parsed = resetSchema.safeParse({ email: form.get("email") });
  if (!parsed.success) return { error: "Enter your work email address." };

  // Reset links only go to company email addresses.
  if (!isWorkEmail(parsed.data.email, allowedEmailDomains())) return { error: "Use your work email address." };

  // Ask Supabase to send the email. Errors are not shown, so nobody can test which emails exist.
  const supabase = await createUserClient();
  const site = publicEnv().NEXT_PUBLIC_SITE_URL;
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${site}/auth/confirm?next=/sign-in/new-password`,
  });
  if (error) console.error("resetPasswordForEmail failed", { code: error.code });

  // Remember the address for 10 minutes to show it on the next screen, without putting it in the URL.
  (await cookies()).set(RESET_EMAIL_COOKIE, parsed.data.email, cookieOptions("/sign-in", 600));
  redirect("/sign-in/forgot/sent");
}
