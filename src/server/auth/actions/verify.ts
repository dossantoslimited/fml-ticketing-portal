"use server";

import { redirect } from "next/navigation";
import { homeFor, isSixDigitCode } from "@/domain/auth-policy";
import { safeNextPath } from "@/lib/auth/cookies";
import { getSignInState } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { logActivity } from "@/server/activity-log";
import type { FormState } from "../form-state";
import { lockoutLogger, supabaseLockStore } from "../lock-store";
import { attemptSecondStep } from "../lockout";
import { codeFailureState, endSession, stampActivity } from "./shared";

// Step 2 of signing in: the 6-digit code from Microsoft Authenticator.

export async function verifyCode(_previous: FormState, form: FormData): Promise<FormState> {
  // The code must be exactly 6 digits; spaces are ignored.
  const code = String(form.get("code") ?? "").replace(/\s/g, "");
  if (!isSixDigitCode(code)) return { error: "Enter all 6 digits." };

  // Only someone who has passed the password step can be here.
  const state = await getSignInState();
  if (!state?.profile?.active) redirect("/sign-in");

  // Find the person's confirmed authenticator; without one they must set it up first.
  const supabase = await createUserClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp.find((f) => f.status === "verified");
  if (!factor) redirect("/sign-in/setup");

  // Check the code, counting wrong ones towards a lock.
  const result = await attemptSecondStep(supabaseLockStore(), lockoutLogger(state.userId), state.userId, async () => {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    return !error;
  });

  // Too many wrong codes: sign out completely and explain on the sign-in page.
  if (result.kind === "locked") {
    await endSession();
    redirect("/sign-in?reason=codes-locked");
  }
  if (result.kind !== "ok") {
    return codeFailureState(result, "That code is incorrect or has expired. Codes change every 30 seconds. Enter the code currently shown in your app.");
  }

  // Signed in: record it and go to the page they asked for, or their home page.
  await stampActivity();
  await logActivity({ action: "auth.signed_in", actor: state.userId });
  redirect(safeNextPath(form.get("next")) ?? homeFor(state.profile.role));
}
