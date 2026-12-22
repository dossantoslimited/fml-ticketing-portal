"use client";

import { useActionState, useState } from "react";
import { Field, FormMessage, cancelButtonClass, inputClass, saveButtonClass } from "@/components/accounts/account-ui";
import { Card, buttonClass } from "@/components/ui/primitives";
import { ROLE_LABEL } from "@/domain/auth-policy";
import { STAFF_ROLES } from "@/domain/staff";
import { cn } from "@/lib/format";
import { addStaff } from "@/server/staff/actions";
import type { StaffFormState } from "@/server/staff/form-state";

/** "Add staff" button and form. After saving, the temporary password is shown once. */
export function AddStaff() {
  const [open, setOpen] = useState(false);
  // A new key gives a fresh, empty form each time it is opened.
  const [round, setRound] = useState(0);

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={cn(buttonClass("primary"), "cursor-pointer self-start")}>
        Add staff
      </button>
    );
  }
  return (
    <AddStaffForm
      key={round}
      onDone={() => {
        setOpen(false);
        setRound((n) => n + 1);
      }}
    />
  );
}

function AddStaffForm({ onDone }: { onDone: () => void }) {
  const [state, action, saving] = useActionState<StaffFormState, FormData>(addStaff, {});
  const [copied, setCopied] = useState(false);
  const role = state.values?.role ?? "staff";

  if (state.created) {
    const c = state.created;
    return (
      <Card aria-label="New staff account" className="flex flex-col gap-3 p-5">
        <h2 className="text-lg font-semibold">Account created for {c.name}</h2>
        <p className="text-[13px] leading-normal">
          Give {c.name} this temporary password in person or by phone. Do not send it by email or chat. At their first sign-in with <b>{c.email}</b> they
          choose their own password and set up Microsoft Authenticator.
        </p>
        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-page px-3.5 py-3">
          <code className="font-mono text-lg font-semibold tracking-wider text-ink">{c.temporaryPassword}</code>
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(c.temporaryPassword).then(() => setCopied(true))}
            className={cn(buttonClass("secondary", "sm"), "cursor-pointer")}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="text-xs text-muted">This password is shown only once. If it is lost, use Manage → Reset password.</p>
        <button type="button" onClick={onDone} className={cn(saveButtonClass, "self-start")}>
          Done
        </button>
      </Card>
    );
  }

  return (
    <Card aria-label="Add staff" className="p-5">
      <form action={action} noValidate className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Add staff</h2>
        <FormMessage state={state} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" name="fullName" state={state} required maxLength={120} autoComplete="off" />
          <Field label="Work email" name="email" type="email" state={state} required maxLength={254} autoComplete="off" hint="A company address. Other addresses cannot sign in." />
        </div>
        <label className="flex max-w-xs flex-col gap-1.5 text-[13px] font-semibold text-ink">
          Role
          <select name="role" defaultValue={role} className={inputClass}>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-muted">A temporary password is created and shown once. They choose their own at first sign-in.</p>
        <div className="flex flex-wrap gap-2.5">
          <button type="submit" disabled={saving} className={saveButtonClass}>
            {saving ? "Creating…" : "Create account"}
          </button>
          <button type="button" onClick={onDone} className={cancelButtonClass}>
            Cancel
          </button>
        </div>
      </form>
    </Card>
  );
}
