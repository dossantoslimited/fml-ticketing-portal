"use client";

import { useActionState } from "react";
import { FormMessage, inputClass, saveButtonClass } from "@/components/accounts/account-ui";
import { Chip } from "@/components/ui/primitives";
import { ROLE_LABEL, type StaffRole } from "@/domain/auth-policy";
import { saveMyProfile } from "@/server/settings/actions";
import type { AccountFormState } from "@/server/accounts/form-state";
import { SettingGroup, SettingRow } from "./setting-row";

/** Settings → General: your display name and phone. Email and role are shown but set by others. */
export function ProfileForm({ fullName, email, phone, role }: { fullName: string; email: string; phone: string; role: StaffRole }) {
  const [state, action, saving] = useActionState<AccountFormState, FormData>(saveMyProfile, {});
  const v = (k: string, d: string) => state.values?.[k] ?? d;
  const err = (k: string) => state.fields?.[k];

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} />
      <SettingGroup title="Profile">
        <SettingRow id="l-name" title="Display name" detail="Shown on records you create and in the activity log.">
          <span className="flex flex-col gap-1">
            <input name="fullName" defaultValue={v("fullName", fullName)} maxLength={120} aria-labelledby="l-name" aria-invalid={err("fullName") ? true : undefined} className={`${inputClass} w-64`} />
            {err("fullName") ? <span className="text-xs font-medium text-bad">{err("fullName")}</span> : null}
          </span>
        </SettingRow>
        <SettingRow title="Email" detail="Your work email. Only a Staff Admin or IT can change it.">
          <span className="text-sm">{email}</span>
        </SettingRow>
        <SettingRow id="l-phone" title="Phone" detail="Used by Staff Admins to reach you about your account.">
          <span className="flex flex-col gap-1">
            <input name="phone" type="tel" defaultValue={v("phone", phone)} maxLength={20} placeholder="+233" aria-labelledby="l-phone" aria-invalid={err("phone") ? true : undefined} className={`${inputClass} w-64`} />
            {err("phone") ? <span className="text-xs font-medium text-bad">{err("phone")}</span> : null}
          </span>
        </SettingRow>
        <SettingRow title="Role" detail="Set by a Staff Admin or IT in Staff and access.">
          <Chip tone="info">{ROLE_LABEL[role]}</Chip>
        </SettingRow>
      </SettingGroup>
      <button type="submit" disabled={saving} className={`${saveButtonClass} self-start`}>
        {saving ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}
