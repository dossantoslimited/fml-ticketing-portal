"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { findSimilarClient } from "@/domain/accounts";
import { registerClient } from "@/server/accounts/actions";
import type { AccountFormState } from "@/server/accounts/form-state";
import { Field, FormMessage, cancelButtonClass, saveButtonClass } from "./account-ui";
import { Card } from "@/components/ui/primitives";

/**
 * The "Register client" panel. Warns while typing if the name looks like a client already on file;
 * the server checks again before saving.
 */
export function RegisterClientForm({ existing }: { existing: { id: string; name: string }[] }) {
  const [state, action, saving] = useActionState<AccountFormState, FormData>(registerClient, {});
  const [name, setName] = useState("");

  // Live warning while typing, or the server's answer after saving.
  const similar = findSimilarClient(name, existing) ?? (state.duplicate && name === state.values?.name ? state.duplicate : undefined);

  return (
    <Card aria-labelledby="register-client-title" className="flex min-w-0 flex-[1_1_340px] flex-col gap-3.5 p-4.5">
      <h2 id="register-client-title" className="text-lg font-semibold">
        Register client
      </h2>
      <form action={action} className="flex flex-col gap-3.5" noValidate>
        <FormMessage state={state} />
        <Field label="Client name" name="name" state={state} placeholder="Name of client" required maxLength={160} onChange={(e) => setName(e.target.value)} autoComplete="organization" />

        {/* Duplicate warning: open the existing profile instead of registering twice. */}
        {similar ? (
          <div role="status" className="rounded-lg bg-warn-bg px-3 py-2.5 text-[13px] leading-normal text-[#5C3300]">
            <strong>{similar.name}</strong> is already registered. <Link href={`/clients/${similar.id}`}>Open its profile</Link> instead of registering it again.
          </div>
        ) : null}

        <Field label="Coordinator" name="coordinatorName" state={state} placeholder="Full name" required maxLength={120} autoComplete="off" />
        <Field label="Email address" name="email" type="email" state={state} placeholder="name@company.com" maxLength={254} autoComplete="off" />
        <Field label="Contact number" name="phone" type="tel" state={state} placeholder="+233" maxLength={20} autoComplete="off" />

        <div className="flex justify-end gap-2">
          <Link href="/clients" className={cancelButtonClass}>
            Cancel
          </Link>
          <button type="submit" disabled={saving || Boolean(similar)} className={saveButtonClass}>
            {saving ? "Saving…" : "Save client"}
          </button>
        </div>
      </form>
    </Card>
  );
}
