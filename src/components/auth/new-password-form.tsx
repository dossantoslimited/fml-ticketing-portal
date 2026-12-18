"use client";

import { useActionState, useId, useState } from "react";
import { passwordRules } from "@/domain/auth-policy";
import { cn } from "@/lib/format";
import { setNewPassword } from "@/server/auth/actions/password";
import { FormError, labelClass, primaryButtonClass } from "./auth-ui";
import { PasswordInput } from "./password-input";

// New password, on first sign-in or after a reset link. The rules tick green as they are met.
export function NewPasswordForm({ fullName, firstSignIn }: { fullName: string; firstSignIn: boolean }) {
  const [state, action, pending] = useActionState(setNewPassword, undefined);
  const [password, setPassword] = useState("");
  const rules = passwordRules(password, fullName);
  const rulesId = useId();

  // Keep a copy of the new password as it is typed, only to update the checklist.
  const trackPassword = (event: React.FormEvent<HTMLFormElement>) => {
    const field = event.target as HTMLInputElement;
    if (field.name === "password") setPassword(field.value);
  };

  return (
    <form action={action} noValidate onInput={trackPassword} className="flex flex-col gap-4">
      <FormError state={state} />

      <label className={labelClass}>
        New password
        <PasswordInput name="password" autoComplete="new-password" describedBy={rulesId} />
      </label>

      {/* Live checklist of the password rules. */}
      <ul id={rulesId} aria-label="Password requirements" className="flex flex-col gap-1 text-[13px]">
        {rules.map((rule) => (
          <li key={rule.id} className={cn("flex items-center gap-2", rule.met ? "text-ok" : "text-muted")}>
            <span aria-hidden="true">{rule.met ? "✓" : "○"}</span>
            {rule.label}
            <span className="sr-only">{rule.met ? "(met)" : "(not met)"}</span>
          </li>
        ))}
      </ul>

      <label className={labelClass}>
        Confirm new password
        <PasswordInput name="confirm" autoComplete="new-password" />
      </label>

      <button type="submit" disabled={pending} className={primaryButtonClass}>
        {pending ? "Saving…" : "Save password"}
      </button>

      {/* After a reset the person signs in again from the start. */}
      {!firstSignIn ? <p className="text-[13px] text-muted">You will then sign in again with your new password and a code from Microsoft Authenticator.</p> : null}
    </form>
  );
}
