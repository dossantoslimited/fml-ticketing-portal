"use client";

import { useState, useTransition } from "react";
import { FormMessage, cancelButtonClass, saveButtonClass } from "@/components/accounts/account-ui";
import { buttonClass } from "@/components/ui/primitives";
import { cn, formatDate } from "@/lib/format";
import { moveToNewPhone, sendMyPasswordLink } from "@/server/settings/actions";
import type { AccountFormState } from "@/server/accounts/form-state";
import { SettingGroup, SettingRow } from "./setting-row";

/** Settings → Password and verification. */
export function SecurityPanel({ authenticatorSince }: { authenticatorSince?: string }) {
  const [state, setState] = useState<AccountFormState>({});
  const [confirmMove, setConfirmMove] = useState(false);
  const [pending, start] = useTransition();
  const run = (action: () => Promise<AccountFormState>) =>
    start(async () => {
      setState(await action());
    });

  return (
    <div className="flex flex-col gap-4">
      <FormMessage state={state} />
      <SettingGroup title="Password">
        <SettingRow title="Password" detail="We send a single-use link to your work email to set a new one.">
          <button type="button" disabled={pending} onClick={() => run(sendMyPasswordLink)} className={cn(buttonClass("secondary"), "cursor-pointer disabled:opacity-60")}>
            Change password
          </button>
        </SettingRow>
      </SettingGroup>
      <SettingGroup title="Two-step verification">
        <SettingRow
          title={
            <>
              Microsoft Authenticator <span className="ml-1 rounded-full bg-ok-bg px-2 py-0.5 text-xs font-semibold text-ok">On</span>
            </>
          }
          detail={`${authenticatorSince ? `Set up on ${formatDate(authenticatorSince)}. ` : ""}A 6-digit code is required at every sign-in, for every account.`}
        >
          {!confirmMove ? (
            <button type="button" onClick={() => setConfirmMove(true)} className={cn(buttonClass("secondary"), "cursor-pointer")}>
              Move to a new phone
            </button>
          ) : null}
        </SettingRow>
        {confirmMove ? (
          <div className="flex flex-col gap-3 px-4 py-3.5">
            <p className="text-[13px] leading-normal">
              Have your new phone ready with Microsoft Authenticator installed. You will be signed out now. At your next sign-in you scan a new QR code, and codes from the old phone stop working.
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={pending} onClick={() => run(moveToNewPhone)} className={saveButtonClass}>
                {pending ? "Signing out…" : "Sign out and set up the new phone"}
              </button>
              <button type="button" onClick={() => setConfirmMove(false)} className={cancelButtonClass}>
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </SettingGroup>
      <p className="text-xs text-muted">Lost your phone? Ask a Staff Admin or IT to reset your verification.</p>
    </div>
  );
}
