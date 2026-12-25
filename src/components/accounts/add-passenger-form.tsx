"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Card } from "@/components/ui/primitives";
import { SEX_LABEL, type Sex } from "@/domain/accounts";
import { addPassenger } from "@/server/accounts/actions";
import { CATEGORY_LABEL } from "@/domain/personnel";
import type { AccountFormState } from "@/server/accounts/form-state";
import { Field, FormMessage, cancelButtonClass, inputClass, saveButtonClass } from "./account-ui";

/**
 * Manual entry of a new passenger (under a client) or customer, for when there is no document
 * to upload yet. The details are copied exactly as printed on the travel document.
 */
export function AddPassengerForm({ client, cancelHref }: { client?: { id: string; name: string }; cancelHref: string }) {
  const [state, action, saving] = useActionState<AccountFormState, FormData>(addPassenger, {});
  const sexError = state.fields?.sex;

  return (
    <Card className="flex max-w-[720px] flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Enter details manually</h2>
        <p className="text-[13px] leading-normal text-muted">Type each field exactly as printed on the passport or Ghana Card. The document itself is added on the profile afterwards.</p>
      </div>
      <form action={action} className="flex flex-col gap-3.5" noValidate>
        {/* Which account the person belongs to. The server checks these again. */}
        <input type="hidden" name="accountType" value={client ? "client" : "customer"} />
        {client ? <input type="hidden" name="clientId" value={client.id} /> : null}

        <FormMessage state={state} />
        {client ? (
          <fieldset aria-describedby={state.fields?.category ? "category-error" : undefined} className="flex flex-col gap-2">
            <legend className="mb-1.5 text-[13px] font-semibold text-ink">Category</legend>
            <div className="flex flex-wrap gap-2">
              {(["expatriate", "local"] as const).map((c) => (
                <label key={c} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-field px-3.5 text-sm font-semibold has-[:checked]:border-action has-[:checked]:bg-info-bg has-[:checked]:text-action">
                  <input type="radio" name="category" value={c} defaultChecked={state.values?.category === c} required className="accent-action" />
                  {CATEGORY_LABEL[c]}
                </label>
              ))}
            </div>
            {state.fields?.category ? (
              <span id="category-error" className="text-xs font-medium text-bad">
                {state.fields.category}
              </span>
            ) : null}
          </fieldset>
        ) : null}
        <Field label="Full name (as on document)" name="fullName" state={state} required maxLength={160} autoComplete="off" />
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label="Date of birth" name="dateOfBirth" type="date" state={state} required />
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink">
            Sex
            <select
              name="sex"
              defaultValue={state.values?.sex ?? ""}
              required
              aria-invalid={sexError ? true : undefined}
              aria-describedby={sexError ? "sex-error" : undefined}
              className={inputClass}
            >
              <option value="" disabled>
                Choose
              </option>
              {(Object.keys(SEX_LABEL) as Sex[]).map((s) => (
                <option key={s} value={s}>
                  {SEX_LABEL[s]} ({s})
                </option>
              ))}
            </select>
            {sexError ? (
              <span id="sex-error" className="text-xs font-medium text-bad">
                {sexError}
              </span>
            ) : null}
          </label>
          <Field label="Nationality" name="nationality" state={state} required maxLength={60} placeholder="Ghanaian" autoComplete="off" />
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <Field label="Email (optional)" name="email" type="email" state={state} maxLength={254} autoComplete="off" />
          <Field label="Phone" name="phone" type="tel" state={state} required maxLength={20} placeholder="+233" autoComplete="off" hint="With the country code, for example +233 24 410 2271." />
        </div>
        <div className="flex justify-end gap-2">
          <Link href={cancelHref} className={cancelButtonClass}>
            Cancel
          </Link>
          <button type="submit" disabled={saving} className={saveButtonClass}>
            {saving ? "Saving…" : client ? "Save personnel" : "Save walk-in"}
          </button>
        </div>
      </form>
    </Card>
  );
}
