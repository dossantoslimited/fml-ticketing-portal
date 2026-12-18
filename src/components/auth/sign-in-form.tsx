"use client";

import Link from "next/link";
import { useActionState } from "react";
import { buttonClass } from "@/components/ui/primitives";
import { cn, formatTime } from "@/lib/format";
import { signIn } from "@/server/auth/actions/sign-in";
import { FormError, Heading, Notice, inputClass, labelClass, primaryButtonClass, textLinkClass } from "./auth-ui";
import { PasswordInput } from "./password-input";

// Step 1: email and password.
export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, undefined);

  // Locked after too many wrong passwords: explain and offer a reset instead of the form.
  if (state?.locked) {
    return (
      <>
        <Heading title="Account locked" />
        <Notice tone="bad" title="Too many incorrect attempts.">
          For security, sign-in to this account is paused for 10 minutes. You can try again at {formatTime(state.locked)} (GMT).
        </Notice>
        <p className="mb-5 text-[13px] leading-relaxed text-muted">
          The account unlocks automatically. To get in sooner, reset your password by email or ask a Staff Admin to unlock it. If you did not make
          these attempts, tell your Staff Admin now.
        </p>
        <Link href="/sign-in/forgot" className={cn(buttonClass("secondary"), "w-full")}>
          Reset password by email
        </Link>
      </>
    );
  }

  // The normal form. noValidate lets the server give one clear message instead of browser pop-ups.
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <FormError state={state} />
      <input type="hidden" name="next" value={next ?? ""} />

      <label className={labelClass}>
        Email
        <input name="email" type="email" autoComplete="username" required maxLength={254} aria-invalid={!!state?.error || undefined} className={inputClass} />
      </label>

      <label className={labelClass}>
        Password
        <PasswordInput name="password" autoComplete="current-password" invalid={!!state?.error} />
      </label>

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Checking…" : "Continue"}
      </button>

      <Link href="/sign-in/forgot" className={textLinkClass}>
        Forgot password?
      </Link>
    </form>
  );
}
