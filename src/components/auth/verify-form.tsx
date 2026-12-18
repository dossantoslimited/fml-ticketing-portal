"use client";

import Link from "next/link";
import { useActionState } from "react";
import { verifyCode } from "@/server/auth/actions/verify";
import { FormError, labelClass, primaryButtonClass } from "./auth-ui";
import { BackToSignIn } from "./back-to-sign-in";
import { CodeInput } from "./code-input";

// Step 2: the 6-digit code from Microsoft Authenticator.
export function VerifyForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(verifyCode, undefined);

  return (
    <>
      {/* The code form. */}
      <form action={action} noValidate className="flex flex-col gap-4">
        <FormError state={state} />
        <input type="hidden" name="next" value={next ?? ""} />
        <label className={labelClass}>
          Verification code
          <CodeInput invalid={!!state?.error} />
        </label>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? "Checking…" : "Verify and sign in"}
        </button>
      </form>

      {/* Help for people without their phone. */}
      <div className="mt-5 flex flex-col gap-2 border-t border-line-soft pt-4 text-[13px]">
        <span className="font-semibold text-ink">No access to your app?</span>
        <span className="text-muted">Lost or replaced your phone? Use a backup code, or ask a Staff Admin to reset your verification.</span>
        <Link href="/sign-in/backup" className="font-semibold text-action">
          Use a backup code
        </Link>
        <BackToSignIn />
      </div>
    </>
  );
}
