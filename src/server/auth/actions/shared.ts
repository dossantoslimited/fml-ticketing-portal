import "server-only";
import { cookies } from "next/headers";
import { codesWarning } from "@/domain/auth-policy";
import { LAST_SEEN_COOKIE, cookieOptions } from "@/lib/auth/cookies";
import { createUserClient } from "@/lib/supabase/server";
import type { CodeResult } from "../lockout";
import type { FormState } from "../form-state";

// Helpers shared by the sign-in actions. Not actions themselves.

// Starts or moves forward the 30-minute inactivity clock.
export async function stampActivity(): Promise<void> {
  (await cookies()).set(LAST_SEEN_COOKIE, String(Date.now()), cookieOptions());
}

// Signs out on this device and clears our own cookie.
export async function endSession(): Promise<void> {
  const supabase = await createUserClient();
  await supabase.auth.signOut({ scope: "local" });
  (await cookies()).delete(LAST_SEEN_COOKIE);
}

// Turns a failed code check into the message for the form. "ok" and "locked" are handled by the caller.
export function codeFailureState(result: Exclude<CodeResult, { kind: "ok" } | { kind: "locked" }>, message: string): FormState {
  if (result.kind === "error") return { error: "Sign-in is unavailable right now. Try again in a few minutes." };
  return { error: message, warning: codesWarning(result.attemptsLeft, result.lockMinutes) };
}
