"use client";

import { useActionState } from "react";
import { FormMessage, inputClass, saveButtonClass } from "@/components/accounts/account-ui";
import { GHANA_BAND_CHOICES, PASSPORT_BAND_CHOICES, RULE_LIMITS, type AgencyRules } from "@/domain/rules";
import { cn } from "@/lib/format";
import { saveDocumentRules, saveSignInRules } from "@/server/settings/actions";
import type { AccountFormState } from "@/server/accounts/form-state";
import { FixedTag, SettingGroup, SettingRow } from "./setting-row";

// A number box with its unit and limits.
function NumberSetting({ name, label, detail, unit, value, state }: { name: keyof typeof RULE_LIMITS; label: string; detail: string; unit: string; value: number; state: AccountFormState }) {
  const [min, max] = RULE_LIMITS[name];
  const error = state.fields?.[name];
  return (
    <SettingRow id={`l-${name}`} title={label} detail={<>{detail} <span id={`h-${name}`}>Between {min} and {max}.</span></>}>
      <span className="flex flex-col gap-1">
        <span className="flex items-center gap-2">
          <input
            name={name}
            type="number"
            min={min}
            max={max}
            step={1}
            defaultValue={state.values?.[name] ?? String(value)}
            aria-labelledby={`l-${name}`}
            aria-describedby={`h-${name}`}
            aria-invalid={error ? true : undefined}
            className={cn(inputClass, "w-24")}
          />
          <span className="text-[13px] text-muted">{unit}</span>
        </span>
        {error ? <span className="text-xs font-medium text-bad">{error}</span> : null}
      </span>
    </SettingRow>
  );
}

// Warning bands as pill-shaped tick boxes.
function Bands({ name, label, choices, on, error }: { name: string; label: string; choices: number[]; on: number[]; error?: string }) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="sr-only">{label}</legend>
      <span className="flex flex-wrap gap-2">
        {choices.map((m) => (
          <label key={m} className="cursor-pointer rounded-full border border-line px-3 py-1.5 text-[13px] has-[:checked]:border-action has-[:checked]:bg-info-bg has-[:checked]:font-semibold has-[:checked]:text-action has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-action">
            <input type="checkbox" name={name} value={m} defaultChecked={on.includes(m)} className="sr-only" />
            {m} {m === 1 ? "month" : "months"}
          </label>
        ))}
      </span>
      {error ? <span className="text-xs font-medium text-bad">{error}</span> : null}
    </fieldset>
  );
}

/** Settings → Document rules (Staff Admin only). */
export function DocumentRulesForm({ rules }: { rules: AgencyRules }) {
  const [state, action, saving] = useActionState<AccountFormState, FormData>(saveDocumentRules, {});
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} />
      <SettingGroup title="Passport for international travel">
        <NumberSetting name="passportMinMonths" label="Minimum validity" detail="Counted from the departure date. Exactly this much passes." unit="months" value={rules.passportMinMonths} state={state} />
        <SettingRow title="Warning bands" detail="Staff are warned when a passport is this close to expiring.">
          <Bands name="passportBands" label="Passport warning bands" choices={PASSPORT_BAND_CHOICES} on={rules.passportBands} error={state.fields?.passportBands} />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title="Ghana Card for domestic travel">
        <SettingRow title="Requirement" detail="Unexpired on the departure date. No minimum validity. Never accepted for international travel.">
          <FixedTag />
        </SettingRow>
        <SettingRow title="Warning bands" detail="Staff are warned when a Ghana Card is this close to expiring.">
          <Bands name="ghanaBands" label="Ghana Card warning bands" choices={GHANA_BAND_CHOICES} on={rules.ghanaBands} error={state.fields?.ghanaBands} />
        </SettingRow>
      </SettingGroup>
      <p className="text-xs text-muted">These are agency policy. Destination, transit and airline requirements may be stricter.</p>
      <button type="submit" disabled={saving} className={cn(saveButtonClass, "self-start")}>
        {saving ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}

/** Settings → Sign-in security (Staff Admin only). */
export function SignInRulesForm({ rules }: { rules: AgencyRules }) {
  const [state, action, saving] = useActionState<AccountFormState, FormData>(saveSignInRules, {});
  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} />
      <SettingGroup title="Lockout and timeouts">
        <NumberSetting name="maxAttempts" label="Incorrect passwords before lockout" detail="After this many incorrect attempts in a row, the account is locked. The same limit applies to authenticator codes." unit="attempts" value={rules.maxAttempts} state={state} />
        <NumberSetting name="lockMinutes" label="Lockout length" detail="Unlocks automatically after this time. A Staff Admin or IT can unlock it sooner." unit="minutes" value={rules.lockMinutes} state={state} />
        <NumberSetting name="idleMinutes" label="Sign out after inactivity" detail="Unsaved changes are lost when a person is signed out." unit="minutes" value={rules.idleMinutes} state={state} />
      </SettingGroup>
      <SettingGroup title="Policy">
        <SettingRow title="Two-step verification" detail="A 6-digit code from Microsoft Authenticator at every sign-in.">
          <span className="rounded-full bg-ok-bg px-2.5 py-1 text-xs font-semibold text-ok">Required</span>
          <FixedTag />
        </SettingRow>
        <SettingRow title="Password rules" detail="At least 8 characters, with a letter, a number and a special character. Must not contain the person’s name.">
          <FixedTag />
        </SettingRow>
        <SettingRow title="Reset link expiry" detail="How long a password reset link works. Set in Supabase (Authentication → Emails), not here.">
          <FixedTag />
        </SettingRow>
      </SettingGroup>
      <button type="submit" disabled={saving} className={cn(saveButtonClass, "self-start")}>
        {saving ? "Saving…" : "Save changes"}
      </button>
    </form>
  );
}
