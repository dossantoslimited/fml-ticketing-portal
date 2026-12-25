"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { Card, buttonClass } from "@/components/ui/primitives";
import type { PassengerDetail } from "@/data/account-views";
import { CLOSE_REASON_LABEL, SEX_LABEL, type CloseReason } from "@/domain/accounts";
import { cn, formatDate } from "@/lib/format";
import { closePassenger, updatePassengerContact } from "@/server/accounts/actions";
import { CATEGORY_LABEL } from "@/domain/personnel";
import type { AccountFormState } from "@/server/accounts/form-state";
import { Detail, Field, FormMessage, NotGiven, cancelButtonClass, inputClass, saveButtonClass } from "./account-ui";

// "May 2024"
const monthYear = (iso: string) => new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Accra" }).format(new Date(iso));

/**
 * "Personal details" on a passenger or customer page. Email and phone can be edited here;
 * name, date of birth, sex and nationality come from the travel document.
 * Also holds the "Close profile" button and its confirmation dialog.
 */
export function PersonalDetails({ p, upcomingTrips }: { p: PassengerDetail; upcomingTrips: number }) {
  const [state, action, saving] = useActionState<AccountFormState, FormData>(updatePassengerContact.bind(null, p.id), {});
  const [editing, setEditing] = useState(false);
  const [closing, setClosing] = useState(false);

  // A successful save closes the form (adjusted during render, as React recommends).
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.saved) setEditing(false);
  }

  return (
    <Card className="flex flex-col gap-3.5 p-4.5">
      <div className="flex items-center justify-between gap-2.5">
        <h2 className="text-base font-semibold">Personal details</h2>
        {!editing && !p.closed ? (
          <button type="button" onClick={() => setEditing(true)} className={cn(buttonClass("secondary", "sm"), "cursor-pointer")}>
            Edit
          </button>
        ) : null}
      </div>
      {!editing && state.saved ? <FormMessage state={state} /> : null}

      <div className="grid grid-cols-2 gap-3.5">
        <Detail label="Full name (as on travel document)" wide>
          {p.fullName.toUpperCase()}
        </Detail>
        <Detail label="Date of birth">{p.dateOfBirth ? formatDate(p.dateOfBirth) : <NotGiven />}</Detail>
        <Detail label="Sex">{p.sex ? SEX_LABEL[p.sex] : <NotGiven />}</Detail>
        <Detail label="Nationality">{p.nationality ?? <NotGiven />}</Detail>
        {p.client ? (
          <Detail label="Client">
            <Link href={`/clients/${p.client.id}`} className="font-normal">
              {p.client.name}
            </Link>
          </Detail>
        ) : (
          <Detail label="Walk-in since">{monthYear(p.createdAt)}</Detail>
        )}
        {!editing ? (
          <>
            {p.client ? <Detail label="Category">{p.category ? CATEGORY_LABEL[p.category] : <NotGiven />}</Detail> : null}
            <Detail label="Email">{p.email ?? <NotGiven />}</Detail>
            <Detail label="Phone">{p.phone ?? <NotGiven />}</Detail>
          </>
        ) : null}
      </div>

      {/* Edit form: category, email and phone. */}
      {editing ? (
        <form action={action} className="flex flex-col gap-3" noValidate>
          <FormMessage state={state.saved ? {} : state} />
          {p.client ? (
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink">
              Category
              <select name="category" defaultValue={state.values?.category ?? p.category ?? ""} aria-invalid={state.fields?.category ? true : undefined} className={inputClass}>
                <option value="" disabled>
                  Choose
                </option>
                <option value="expatriate">{CATEGORY_LABEL.expatriate}</option>
                <option value="local">{CATEGORY_LABEL.local}</option>
              </select>
              {state.fields?.category ? <span className="text-xs font-medium text-bad">{state.fields.category}</span> : null}
            </label>
          ) : null}
          <Field label="Email" name="email" type="email" state={state} defaultValue={p.email} maxLength={254} autoComplete="off" />
          <Field label="Phone" name="phone" type="tel" state={state} defaultValue={p.phone} required maxLength={20} autoComplete="off" hint="With the country code, for example +233 24 410 2271." />
          <div className="flex flex-col gap-2.5 border-t border-line-soft pt-3">
            <span className="text-xs leading-normal text-muted">
              Name, date of birth, sex and nationality come from the verified travel document. To change them, upload a new document.
            </span>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(false)} className={cancelButtonClass}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className={saveButtonClass}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
        </form>
      ) : null}

      {/* Closing the profile, or why it is closed. */}
      {!editing ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft pt-3">
          {p.closed ? (
            <span className="text-xs text-muted">
              Closed on {formatDate(p.closed.at)}. Reason: {CLOSE_REASON_LABEL[p.closed.reason]}. A Staff Admin can reopen it with Reopen profile at the top of this page.
            </span>
          ) : (
            <>
              <span className="min-w-[200px] flex-1 text-xs text-muted">
                {p.isCustomer
                  ? "Close the profile when the traveller asks, or no longer travels with the agency."
                  : "If the person changes employer, close this profile and register them under the new company. Existing records are not transferred."}
              </span>
              <button type="button" onClick={() => setClosing(true)} className={cn(buttonClass("secondary", "sm"), "cursor-pointer border-bad-line text-bad hover:border-bad hover:text-bad")}>
                Close profile
              </button>
            </>
          )}
        </div>
      ) : null}

      {/* Once the profile is closed the page reloads with p.closed set, which removes the dialog. */}
      {closing && !p.closed ? <CloseDialog p={p} upcomingTrips={upcomingTrips} onCancel={() => setClosing(false)} /> : null}
    </Card>
  );
}

/** Confirmation before closing a profile, with the reason. */
function CloseDialog({ p, upcomingTrips, onCancel }: { p: PassengerDetail; upcomingTrips: number; onCancel: () => void }) {
  const [state, action, saving] = useActionState<AccountFormState, FormData>(closePassenger.bind(null, p.id), {});
  const dialog = useRef<HTMLDialogElement>(null);

  // Open as a modal: focus moves inside, the page behind is inert and Escape cancels.
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const trips = upcomingTrips === 1 ? "1 upcoming trip stays" : `${upcomingTrips} upcoming trips stay`;
  const from = p.client ? `${p.client.name}’s active personnel` : "the active walk-ins";

  return (
    <dialog
      ref={dialog}
      aria-labelledby="close-title"
      onCancel={onCancel}
      onClose={onCancel}
      className="m-auto mt-[120px] w-[calc(100%-40px)] max-w-[460px] rounded-lg border border-line bg-white p-6 text-body shadow-[0_20px_50px_rgba(0,0,0,.25)] backdrop:bg-[rgba(14,26,43,.45)]"
    >
      <form action={action} className="flex flex-col gap-3.5">
        <h2 id="close-title" className="text-xl font-semibold">
          Close {p.fullName}’s profile?
        </h2>
        <p className="leading-normal">
          They are removed from {from}.{upcomingTrips ? ` Their ${trips} booked but stop receiving reminders.` : ""}
        </p>
        <FormMessage state={state} />
        <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
          Reason
          <select name="reason" defaultValue={p.isCustomer ? "requested_by_client" : "changed_employer"} className={inputClass} aria-invalid={state.fields?.reason ? true : undefined}>
            {(Object.keys(CLOSE_REASON_LABEL) as CloseReason[])
              .filter((r) => !p.isCustomer || (r !== "changed_employer" && r !== "left_company"))
              .map((r) => (
                <option key={r} value={r}>
                  {p.isCustomer && r === "requested_by_client" ? "Requested by the traveller" : CLOSE_REASON_LABEL[r]}
                </option>
              ))}
          </select>
          {state.fields?.reason ? <span className="text-xs font-medium text-bad">{state.fields.reason}</span> : null}
        </label>
        <p className="text-[13px] leading-normal text-muted">A closed profile can be reopened by a Staff Admin. It is reviewed for deletion after the retention period.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={cancelButtonClass}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={cn(saveButtonClass, "border-bad bg-bad hover:border-bad-ink hover:bg-bad-ink")}>
            {saving ? "Closing…" : "Close profile"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
