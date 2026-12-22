"use client";

import { useActionState, useState } from "react";
import { inputClass } from "@/components/accounts/account-ui";
import { Card, buttonClass } from "@/components/ui/primitives";
import { CANCEL_REASON_LABEL, type CancelReason } from "@/domain/trips";
import { cn } from "@/lib/format";
import { cancelTrip } from "@/server/trips/actions";

/** Cancel a booked trip: choose a reason, then confirm. The trip stays on record as cancelled. */
export function CancelTrip({ tripId, route, returnTo }: { tripId: string; route: string; returnTo: "profile" | "trips" }) {
  const [state, action, pending] = useActionState(cancelTrip.bind(null, tripId), {});
  const [open, setOpen] = useState(false);
  const error = state.fields?.reason;

  return (
    <Card aria-label="Cancel trip" className="flex flex-col gap-3 p-5">
      <h2 className="text-lg font-semibold">Cancel trip</h2>
      <p className="text-[13px] text-muted">The trip stays on record as cancelled, and stops counting on the Dashboard. A cancelled trip cannot be booked again: add a new trip instead.</p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className={cn(buttonClass("secondary"), "cursor-pointer self-start border-bad-line text-bad")}>
          Cancel this trip
        </button>
      ) : (
        <form action={action} className="flex flex-col gap-3">
          <input type="hidden" name="returnTo" value={returnTo} />
          {state.error ? (
            <p role="alert" className="rounded-lg bg-bad-bg px-3.5 py-2.5 text-[13px] text-bad-ink">
              {state.error}
            </p>
          ) : null}
          <label className="flex max-w-sm flex-col gap-1.5 text-[13px] font-semibold text-ink">
            Reason
            <select name="reason" defaultValue="" required className={inputClass} aria-invalid={error ? true : undefined} aria-describedby={error ? "reason-error" : undefined}>
              <option value="" disabled>
                Choose a reason…
              </option>
              {(Object.keys(CANCEL_REASON_LABEL) as CancelReason[]).map((k) => (
                <option key={k} value={k}>
                  {CANCEL_REASON_LABEL[k]}
                </option>
              ))}
            </select>
            {error ? (
              <span id="reason-error" className="text-xs font-medium text-bad">
                {error}
              </span>
            ) : null}
          </label>
          <div className="flex flex-wrap gap-2.5">
            <button type="submit" disabled={pending} className={cn(buttonClass("primary"), "cursor-pointer border-bad bg-bad hover:bg-bad-ink disabled:opacity-60")}>
              {pending ? "Cancelling…" : `Cancel trip ${route}`}
            </button>
            <button type="button" onClick={() => setOpen(false)} className={cn(buttonClass("secondary"), "cursor-pointer")}>
              Keep the trip
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}
