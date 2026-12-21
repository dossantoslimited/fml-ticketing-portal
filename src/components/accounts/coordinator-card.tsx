"use client";

import { useActionState, useState } from "react";
import { Card, buttonClass } from "@/components/ui/primitives";
import type { ClientDetail } from "@/data/account-views";
import { updateCoordinator } from "@/server/accounts/actions";
import type { AccountFormState } from "@/server/accounts/form-state";
import { cn } from "@/lib/format";
import { Detail, Field, FormMessage, NotGiven, cancelButtonClass, saveButtonClass } from "./account-ui";

/** The client's coordinator: shown as details, with an Edit button that turns it into a form. */
export function CoordinatorCard({ clientId, coordinator }: { clientId: string; coordinator: ClientDetail["coordinator"] }) {
  const [state, action, saving] = useActionState<AccountFormState, FormData>(updateCoordinator.bind(null, clientId), {});
  const [editing, setEditing] = useState(false);

  // A successful save closes the form and shows "saved" above the details.
  // (Adjusted during render when a new result arrives, as React recommends, rather than in an effect.)
  const [seen, setSeen] = useState(state);
  if (state !== seen) {
    setSeen(state);
    if (state.saved) setEditing(false);
  }

  return (
    <Card className="flex flex-col gap-3.5 p-4.5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold">Coordinator</h2>
        {!editing ? (
          <button type="button" onClick={() => setEditing(true)} className={cn(buttonClass("secondary", "sm"), "cursor-pointer")}>
            Edit
          </button>
        ) : null}
      </div>

      {editing ? (
        <form action={action} className="flex flex-col gap-3" noValidate>
          <FormMessage state={state.saved ? {} : state} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Name" name="name" state={state} defaultValue={coordinator.name} required maxLength={120} autoComplete="off" />
            <Field label="Role" name="role" state={state} defaultValue={coordinator.role} maxLength={80} autoComplete="off" />
            <Field label="Email" name="email" type="email" state={state} defaultValue={coordinator.email} required maxLength={254} autoComplete="off" />
            <Field label="Phone" name="phone" type="tel" state={state} defaultValue={coordinator.phone} required maxLength={20} autoComplete="off" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(false)} className={cancelButtonClass}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={saveButtonClass}>
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      ) : (
        <>
          {state.saved ? <FormMessage state={state} /> : null}
          <div className="grid grid-cols-2 gap-3.5">
            <Detail label="Name">{coordinator.name ?? <NotGiven />}</Detail>
            <Detail label="Role">{coordinator.role ?? <NotGiven />}</Detail>
            <Detail label="Email">{coordinator.email ? <a href={`mailto:${coordinator.email}`} className="font-normal">{coordinator.email}</a> : <NotGiven />}</Detail>
            <Detail label="Phone">{coordinator.phone ?? <NotGiven />}</Detail>
          </div>
        </>
      )}
    </Card>
  );
}
