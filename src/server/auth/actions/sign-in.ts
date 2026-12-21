"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isWorkEmail } from "@/domain/auth-policy";
import { safeNextPath } from "@/lib/auth/cookies";
import { allowedEmailDomains } from "@/lib/env/server";
import { getSignInState, nextSignInStep } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import type { FormState } from "../form-state";
import { supabaseLockStore, lockoutLogger } from "../lock-store";
import { attemptSignIn } from "../lockout";
import { endSession, stampActivity } from "./shared";

// Step 1 of signing in: email and password, with the 5-attempt lockout.

// What the form must contain. Checked here on the server, whatever the browser already checked.
const credentialsSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
});

export async function signIn(_previous: FormState, form: FormData): Promise<FormState> {
  // Reject an empty or malformed form before touching the database.
  const parsed = credentialsSchema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "Enter your work email and password." };
  const { email, password } = parsed.data;

  // Only company email addresses may sign in. Checked before the password, so it costs no attempt.
  if (!isWorkEmail(email, allowedEmailDomains())) return { error: "Use your work email address." };

  // Check the password through the lockout rules.
  const supabase = await createUserClient();
  const result = await attemptSignIn(
    supabaseLockStore(),
    async (e, p) => {
      const { error } = await supabase.auth.signInWithPassword({ email: e, password: p });
      if (!error) return "ok";
      // Only a wrong email or password counts as a failed attempt; outages do not.
      return error.code === "invalid_credentials" || error.code === "email_not_confirmed" ? "invalid" : "error";
    },
    lockoutLogger(),
    email,
    password,
  );

  // Show the outcome on the form when the password step did not pass.
  if (result.kind === "locked") return { locked: result.until };
  if (result.kind === "invalid") return { error: result.message, warning: result.warning };
  if (result.kind === "error") return { error: result.message };

  // Password accepted: start the inactivity clock and look up the staff profile.
  await stampActivity();
  const state = await getSignInState();
  if (!state) return { error: "Sign-in is unavailable right now. Try again in a few minutes." };

  // A login without an active staff profile gets no further.
  if (!state.profile?.active) {
    await endSession();
    return { error: "This account does not have access. Ask a Staff Admin." };
  }

  // A password alone never finishes sign-in: send the person to their next step.
  const step = nextSignInStep(state) ?? "/sign-in/verify";
  const next = safeNextPath(form.get("next"));
  redirect(step === "/sign-in/verify" && next ? `${step}?next=${encodeURIComponent(next)}` : step);
}
