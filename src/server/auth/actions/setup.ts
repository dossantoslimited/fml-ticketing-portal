"use server";

import { z } from "zod";
import { isSixDigitCode } from "@/domain/auth-policy";
import { getSignInState } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";
import { logActivity } from "@/server/activity-log";
import { generateBackupCodes, hashBackupCode } from "../backup-codes";
import type { SetupResult, SetupStart } from "../form-state";
import { lockoutLogger, supabaseLockStore } from "../lock-store";
import { attemptSecondStep } from "../lockout";
import { stampActivity } from "./shared";

// First sign-in (or after a lost phone): connect Microsoft Authenticator, then issue backup codes.

// Creates a new authenticator link and returns the QR code to scan.
export async function beginSetup(): Promise<SetupStart> {
  // Only allowed once the person has their own password and no authenticator yet.
  const state = await getSignInState();
  if (!state?.profile?.active) return { error: "Sign in again to continue." };
  if (state.profile.must_change_password) return { error: "Choose your own password first." };
  if (state.hasAuthenticator) return { error: "Two-step verification is already set up." };

  // Remove half-finished set-ups from earlier visits so they do not pile up.
  const supabase = await createUserClient();
  const { data: existing } = await supabase.auth.mfa.listFactors();
  for (const factor of existing?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  // Ask Supabase for a new authenticator secret and its QR code.
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${Date.now()}` });
  if (error || !data) return { error: "Could not start set-up. Try again." };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

// Confirms the first code from the app, then creates and saves new backup codes.
export async function confirmSetup(factorId: string, code: string): Promise<SetupResult> {
  // Check the inputs: a real id and a 6-digit code.
  if (!z.uuid().safeParse(factorId).success) return { error: "Start set-up again." };
  const cleanCode = code.replace(/\s/g, "");
  if (!isSixDigitCode(cleanCode)) return { error: "Enter all 6 digits." };

  // Only a signed-in, active staff member can finish set-up.
  const state = await getSignInState();
  if (!state?.profile?.active) return { error: "Sign in again to continue." };

  // Check the code, with the same wrong-code limit as normal sign-in.
  const supabase = await createUserClient();
  const result = await attemptSecondStep(supabaseLockStore(), lockoutLogger(state.userId), state.userId, async () => {
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: cleanCode });
    return !error;
  });
  if (result.kind === "locked") return { error: "Too many incorrect codes. Wait 10 minutes, then start set-up again." };
  if (result.kind !== "ok") return { error: "That code is incorrect or has expired. Enter the code currently shown in your app." };

  // Make new backup codes and save only their hashes, replacing any old ones in one database step.
  const codes = generateBackupCodes();
  const hashes = await Promise.all(codes.map(hashBackupCode));
  const { error: saveError } = await createAdminClient().rpc("replace_backup_codes", { p_user_id: state.userId, p_code_hashes: hashes });
  if (saveError) return { error: "Verification is set up, but backup codes could not be saved. Ask a Staff Admin." };

  // Done: record it and hand the codes back to be shown once.
  await stampActivity();
  await logActivity({ action: "auth.authenticator_set_up", actor: state.userId });
  return { codes };
}
