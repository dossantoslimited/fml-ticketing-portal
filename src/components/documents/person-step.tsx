"use client";

import Link from "next/link";
import { useState } from "react";
import { inputClass } from "@/components/accounts/account-ui";
import { Card, Chip, buttonClass } from "@/components/ui/primitives";
import type { IntakeChoices, IntakePerson } from "@/data/document-views";
import { isValidPhone } from "@/domain/accounts";
import { cn } from "@/lib/format";

/** Who the document is for. "new-customer" creates a customer from the document's details. */
export interface ChosenPerson {
  kind: "client" | "customer";
  clientId?: string;
  clientName?: string;
  passengerId: string;
  name: string;
  person?: IntakePerson;
  /** For a new customer: their phone number, required. */
  phone?: string;
}

// Two big toggle buttons: Passenger / Customer.
function Segment({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "min-h-10 cursor-pointer rounded-lg border px-4 text-sm font-semibold",
        on ? "border-action bg-info-bg text-action" : "border-field bg-white text-body hover:border-action",
      )}
    >
      {children}
    </button>
  );
}

/** Step 1: choose the client and passenger, or a customer (or a new one). */
export function PersonStep({
  choices,
  chosen,
  onChoose,
}: {
  choices: IntakeChoices;
  chosen: ChosenPerson | null;
  onChoose: (person: ChosenPerson | null) => void;
}) {
  const [kind, setKind] = useState<"client" | "customer">(chosen?.kind ?? (choices.clients.length ? "client" : "customer"));
  const [clientId, setClientId] = useState(chosen?.clientId ?? choices.clients[0]?.id ?? "");
  const client = choices.clients.find((c) => c.id === clientId);
  const [passengerId, setPassengerId] = useState(chosen?.passengerId ?? client?.passengers[0]?.id ?? "");
  const [customerId, setCustomerId] = useState(chosen?.kind === "customer" ? chosen.passengerId : "new-customer");
  const [phone, setPhone] = useState(chosen?.phone ?? "");
  const [phoneTried, setPhoneTried] = useState(false);

  // Once chosen, the step folds into a one-line summary with a Change link.
  if (chosen) {
    return (
      <Card aria-label="Step 1: person" className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4">
        <span className="flex items-center gap-2">
          <span className="text-[13px] text-muted">Account type</span>
          <Chip tone={chosen.kind === "client" ? "co" : "ind"}>{chosen.kind === "client" ? "Client personnel" : "Walk-in"}</Chip>
        </span>
        {chosen.clientName ? (
          <span className="flex items-center gap-2">
            <span className="text-[13px] text-muted">Client</span>
            <strong>{chosen.clientName}</strong>
          </span>
        ) : null}
        <span className="flex items-center gap-2">
          <span className="text-[13px] text-muted">{chosen.kind === "client" ? "Personnel" : "Walk-in"}</span>
          <strong>{chosen.name}</strong>
        </span>
        <button type="button" onClick={() => onChoose(null)} className="ml-auto cursor-pointer text-sm font-semibold text-action underline">
          Change
        </button>
      </Card>
    );
  }

  const passenger = client?.passengers.find((p) => p.id === passengerId);
  const customer = choices.customers.find((p) => p.id === customerId);
  const isNew = kind === "customer" && customerId === "new-customer";
  const phoneProblem = isNew && !isValidPhone(phone.trim()) ? "Enter the traveller's phone number with its country code, for example +233 24 410 2271." : "";
  const ready = kind === "client" ? Boolean(client && passenger) : (isNew && !phoneProblem) || Boolean(customer);

  const confirm = () => {
    setPhoneTried(true);
    if (!ready) return;
    if (kind === "client" && client && passenger) {
      onChoose({ kind, clientId: client.id, clientName: client.name, passengerId: passenger.id, name: passenger.name, person: passenger });
    } else if (kind === "customer") {
      onChoose(customer ? { kind, passengerId: customer.id, name: customer.name, person: customer } : { kind, passengerId: "new-customer", name: "New walk-in, from the document", phone: phone.trim() });
    }
  };

  return (
    <Card aria-label="Step 1: person" className="flex flex-col gap-4 border-[1.5px] border-action p-5">
      <h2 className="text-lg font-semibold">1. Who is this document for?</h2>
      <div role="group" aria-label="Account type" className="flex flex-wrap gap-2">
        <Segment on={kind === "client"} onClick={() => setKind("client")}>Client personnel</Segment>
        <Segment on={kind === "customer"} onClick={() => setKind("customer")}>Walk-in</Segment>
      </div>

      <div className="flex flex-wrap items-end gap-3.5">
        {kind === "client" ? (
          choices.clients.length ? (
            <>
              <label className="flex min-w-[220px] flex-col gap-1.5 text-[13px] font-semibold text-ink">
                Client
                <select
                  className={inputClass}
                  value={clientId}
                  onChange={(e) => {
                    setClientId(e.target.value);
                    setPassengerId(choices.clients.find((c) => c.id === e.target.value)?.passengers[0]?.id ?? "");
                  }}
                >
                  {choices.clients.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              {client?.passengers.length ? (
                <label className="flex min-w-[220px] flex-col gap-1.5 text-[13px] font-semibold text-ink">
                  Personnel
                  <select className={inputClass} value={passengerId} onChange={(e) => setPassengerId(e.target.value)}>
                    {client.passengers.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <p className="text-[13px] text-muted">{client?.name} has no personnel yet.</p>
              )}
              {client ? (
                <Link href={`/clients/${client.id}/passengers/new`} className="pb-2.5 text-sm font-semibold">
                  Add new personnel
                </Link>
              ) : null}
            </>
          ) : (
            <p className="text-[13px] text-muted">
              No clients yet. <Link href="/clients?register=1" className="font-semibold">Register a client</Link> first.
            </p>
          )
        ) : (
          <label className="flex min-w-[260px] flex-col gap-1.5 text-[13px] font-semibold text-ink">
            Walk-in
            <select className={inputClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="new-customer">New walk-in (created from the document)</option>
              {choices.customers.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
        )}
        {isNew ? (
          <label className="flex min-w-[220px] flex-col gap-1.5 text-[13px] font-semibold text-ink">
            Phone
            <input
              type="tel"
              value={phone}
              maxLength={20}
              placeholder="+233"
              autoComplete="off"
              onChange={(e) => setPhone(e.target.value)}
              onBlur={() => setPhoneTried(true)}
              aria-invalid={phoneTried && phoneProblem ? true : undefined}
              aria-describedby={phoneTried && phoneProblem ? "new-phone-error" : undefined}
              className={inputClass}
            />
            {phoneTried && phoneProblem ? (
              <span id="new-phone-error" className="text-xs font-medium text-bad">
                {phoneProblem}
              </span>
            ) : null}
          </label>
        ) : null}
        <button type="button" onClick={confirm} disabled={kind === "client" ? !ready : false} className={cn(buttonClass("primary"), "cursor-pointer disabled:cursor-not-allowed disabled:opacity-45")}>
          Continue
        </button>
      </div>
    </Card>
  );
}
