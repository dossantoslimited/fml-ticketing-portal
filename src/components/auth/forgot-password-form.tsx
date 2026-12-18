"use client";

import Link from "next/link";
import { useActionState } from "react";
import { requestReset } from "@/server/auth/actions/password";
import { FormError, inputClass, labelClass, primaryButtonClass, textLinkClass } from "./auth-ui";

// "Forgot password": asks for the work email and sends a reset link.
export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestReset, undefined);

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <FormError state={state} />
      <label className={labelClass}>
        Email
        <input name="email" type="email" autoComplete="username" required maxLength={254} aria-invalid={!!state?.error || undefined} className={inputClass} />
      </label>
      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Sending…" : "Send reset link"}
      </button>
      <Link href="/sign-in" className={textLinkClass}>
        Back to sign in
      </Link>
    </form>
  );
}
