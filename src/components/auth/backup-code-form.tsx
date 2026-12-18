"use client";

import Link from "next/link";
import { useActionState } from "react";
import { cn } from "@/lib/format";
import { redeemBackupCode } from "@/server/auth/actions/backup-code";
import { FormError, inputClass, labelClass, primaryButtonClass } from "./auth-ui";

// Lost phone: sign in with one of the saved backup codes.
export function BackupCodeForm() {
  const [state, action, pending] = useActionState(redeemBackupCode, undefined);

  return (
    <>
      {/* The backup code form. */}
      <form action={action} noValidate className="flex flex-col gap-4">
        <FormError state={state} />
        <label className={labelClass}>
          Backup code
          <input
            name="code"
            autoComplete="off"
            required
            maxLength={9}
            placeholder="4KT9-QW2M"
            aria-invalid={!!state?.error || undefined}
            className={cn(inputClass, "uppercase tracking-widest")}
          />
        </label>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Checking…" : "Verify and sign in"}
        </button>
      </form>

      {/* What happens next, and the way back to the authenticator. */}
      <p className="mt-4 text-[13px] text-muted">
        After signing in with a backup code, you set up Microsoft Authenticator again straight away. A Staff Admin is notified.
      </p>
      <Link href="/sign-in/verify" className="mt-4 block text-[13px] font-semibold text-action">
        Use Microsoft Authenticator instead
      </Link>
    </>
  );
}
