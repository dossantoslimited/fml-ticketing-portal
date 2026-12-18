"use server";

import { redirect } from "next/navigation";
import { normaliseBackupCode } from "@/domain/auth-policy";
import { getSignInState } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";
import { logActivity } from "@/server/activity-log";
import { findMatchingCode } from "../backup-codes";
import type { FormState } from "../form-state";
import { lockoutLogger, supabaseLockStore } from "../lock-store";
import { attemptSecondStep } from "../lockout";
import { codeFailureState, endSession } from "./shared";

// Lost phone: sign in with a one-time backup code, then set up the authenticator again.

export async function redeemBackupCode(_previous: FormState, form: FormData): Promise<FormState> {
  // Accept codes typed with or without the dash, in any letter case.
  const code = normaliseBackupCode(String(form.get("code") ?? ""));
  if (!code) return { error: "Enter a backup code like 4KT9-QW2M." };

  // Only someone who has passed the password step can be here.
  const state = await getSignInState();
  if (!state?.profile?.active) redirect("/sign-in");
  const userId = state.userId;
  const admin = createAdminClient();

  // Check the code against the unused ones and mark it used in the same step.
  const result = await attemptSecondStep(supabaseLockStore(), lockoutLogger(userId), userId, async () => {
    const { data: unused, error } = await admin.from("backup_codes").select("id, code_hash").eq("user_id", userId).is("used_at", null);
    if (error) throw new Error(`backup_codes read failed: ${error.code}`);

    const matchId = await findMatchingCode(code, unused ?? []);
    if (!matchId) return false;

    // Only succeeds if nobody used this code a moment ago.
    const { data: used } = await admin.rpc("use_backup_code", { p_code_id: matchId, p_user_id: userId });
    return used === true;
  });

  // Too many wrong codes: sign out completely.
  if (result.kind === "locked") {
    await endSession();
    redirect("/sign-in?reason=codes-locked");
  }
  if (result.kind !== "ok") return codeFailureState(result, "That backup code is incorrect or has already been used.");

  // Remove the old authenticator: it may be on a lost phone.
  const { data: factors } = await admin.auth.admin.mfa.listFactors({ userId });
  for (const factor of factors?.factors ?? []) {
    await admin.auth.admin.mfa.deleteFactor({ userId, id: factor.id });
  }

  // Record it so Staff Admins can see a backup code was used.
  await logActivity({ action: "auth.backup_code_used", actor: userId, detail: { notifyStaffAdmins: true } });

  // Refresh the session so it notices the authenticator is gone, then set up a new one.
  await (await createUserClient()).auth.refreshSession();
  redirect("/sign-in/setup");
}
