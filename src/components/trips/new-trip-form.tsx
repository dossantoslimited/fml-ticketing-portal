"use client";

import Link from "next/link";
import { useActionState, useMemo, useState, type ComponentProps } from "react";
import { inputClass } from "@/components/accounts/account-ui";
import { Card, Chip, buttonClass, type Tone } from "@/components/ui/primitives";
import type { TripChoices, TripDetail, TripPerson } from "@/data/trip-views";
import { assessTrip, type CheckResult } from "@/domain/readiness";
import { MAX_SEGMENTS, isDomestic, segmentProblems, toStoredTime, type Segment } from "@/domain/trips";
import { cn } from "@/lib/format";
import { createTrip, updateTrip } from "@/server/trips/actions";

const emptySegment = (from = "ACC"): Segment => ({ flight: "", from, to: "", departs: "", arrives: "" });

// Chip colour and wording for the live document check.
const RESULT: Record<CheckResult, [Tone, string]> = {
  passed: ["ok", "Meets requirement"],
  review: ["warn", "Needs review"],
  failed: ["bad", "Does not meet requirement"],
  pending: ["na", "Not checked yet"],
};

// One small labelled input inside a segment.
function SegmentInput({ label, error, ...input }: { label: string; error?: string } & ComponentProps<"input">) {
  return (
    <label className="flex flex-col gap-1 text-[13px] font-semibold text-ink">
      {label}
      <input {...input} aria-invalid={error ? true : undefined} className={inputClass} />
      {error ? <span className="text-xs font-medium text-bad">{error}</span> : null}
    </label>
  );
}

/**
 * New trip: who travels, the flights, and a live check of their document against the dates.
 * With `existing`, the same form changes a booked trip; who travels is then fixed.
 */
export function NewTripForm({
  choices,
  existing,
  initialPassengerId,
  returnTo,
  cancelHref,
}: {
  choices: TripChoices;
  existing?: TripDetail;
  initialPassengerId?: string;
  returnTo: "profile" | "trips";
  cancelHref: string;
}) {
  const startClient = choices.clients.find((c) => c.passengers.some((p) => p.id === initialPassengerId));
  const startCustomer = choices.customers.find((p) => p.id === initialPassengerId);
  const [kind, setKind] = useState<"client" | "customer">(startCustomer ? "customer" : choices.clients.length ? "client" : "customer");
  const [clientId, setClientId] = useState(startClient?.id ?? choices.clients[0]?.id ?? "");
  const client = choices.clients.find((c) => c.id === clientId);
  const [passengerId, setPassengerId] = useState(initialPassengerId ?? client?.passengers[0]?.id ?? "");
  const [customerId, setCustomerId] = useState(startCustomer?.id ?? choices.customers[0]?.id ?? "");
  const [segments, setSegments] = useState<Segment[]>(existing?.segments ?? [emptySegment()]);
  const [ticketName, setTicketName] = useState(existing?.ticketName ?? "");
  const [touched, setTouched] = useState(false);
  const [state, action, pending] = useActionState(existing ? updateTrip.bind(null, existing.id) : createTrip, {});

  const person: TripPerson | undefined = existing ? existing.person : kind === "client" ? client?.passengers.find((p) => p.id === passengerId) : choices.customers.find((p) => p.id === customerId);
  const problems = useMemo(() => segmentProblems(segments), [segments]);
  const errors = { ...(touched ? problems : {}), ...state.fields };

  // The live check: the same rules as the readiness pill, run on the dates typed so far.
  const check = (() => {
    const first = segments[0];
    const last = segments[segments.length - 1];
    if (!person || !first?.departs || !last?.arrives || problems["0.departs"]) return null;
    const domestic = isDomestic(segments);
    const trip = {
      id: "new",
      passengerId: person.id,
      route: "",
      flight: "",
      departsAt: toStoredTime(first.departs),
      arrivesAt: toStoredTime(last.arrives),
      domestic,
      status: "booked" as const,
      nameMatch: "not_checked" as const,
    };
    const [documentCheck, validity] = assessTrip(trip, { id: person.id, fullName: person.name, accountType: existing ? (existing.person.isCustomer ? "customer" : "client") : kind }, person.documents, { passportMinMonths: choices.passportMinMonths });
    return { documentCheck, validity, domestic };
  })();

  const setSegment = (i: number, key: keyof Segment, value: string) =>
    setSegments((all) => all.map((s, n) => (n === i ? { ...s, [key]: key === "from" || key === "to" ? value.toUpperCase().slice(0, 3) : key === "flight" ? value.toUpperCase() : value } : s)));

  return (
    <Card aria-label="Manual entry" className="flex flex-col gap-5 border-[1.5px] border-action p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{existing ? "Flights and ticket" : "Manual entry"}</h2>
        {existing ? null : (
          <Link href={cancelHref} aria-label="Close" className="text-xl text-muted no-underline hover:text-ink">
            ×
          </Link>
        )}
      </div>

      <form
        action={action}
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          setTouched(true);
          if (Object.keys(problems).length || !person) e.preventDefault();
        }}
      >
        <input type="hidden" name="passengerId" value={person?.id ?? ""} />
        <input type="hidden" name="segments" value={JSON.stringify(segments)} />
        <input type="hidden" name="returnTo" value={returnTo} />
        {state.error ? (
          <p role="alert" className="rounded-lg bg-bad-bg px-3.5 py-2.5 text-[13px] text-bad-ink">
            {state.error}
          </p>
        ) : null}

        {existing ? null : (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] font-semibold text-ink">1. Booking type</legend>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="kind" checked={kind === "client"} onChange={() => setKind("client")} className="accent-action" />
              Client personnel
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="kind" checked={kind === "customer"} onChange={() => setKind("customer")} className="accent-action" />
              Walk-in
            </label>
          </div>
        </fieldset>
        )}

        <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]">
          {existing ? (
            <span className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink">
              Passenger
              <span className="flex min-h-10 items-center text-sm font-normal text-body">
                {existing.person.name}
                {existing.person.clientName ? `, ${existing.person.clientName}` : existing.person.isCustomer ? ", walk-in" : ""}
              </span>
            </span>
          ) : kind === "client" ? (
            choices.clients.length ? (
              <>
                <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink">
                  2. Client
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
                <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink">
                  3. Personnel
                  {client?.passengers.length ? (
                    <select className={inputClass} value={passengerId} onChange={(e) => setPassengerId(e.target.value)}>
                      {client.passengers.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-normal text-muted">
                      No personnel yet. <Link href={`/clients/${clientId}/passengers/new`}>Add one</Link>.
                    </span>
                  )}
                </label>
              </>
            ) : (
              <p className="text-[13px] text-muted">
                No clients yet. <Link href="/clients?register=1">Register a client</Link> first.
              </p>
            )
          ) : choices.customers.length ? (
            <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink">
              2. Walk-in
              <select className={inputClass} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                {choices.customers.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </label>
          ) : (
            <p className="text-[13px] text-muted">
              No walk-ins yet. <Link href="/customers/new">Add a walk-in</Link> first.
            </p>
          )}
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink">
            Name on ticket (optional)
            <input name="ticketName" value={ticketName} onChange={(e) => setTicketName(e.target.value.toUpperCase())} autoComplete="off" className={inputClass} aria-invalid={errors.ticketName ? true : undefined} />
            <span className="text-xs font-normal text-muted">{errors.ticketName ?? "Compared with the verified document, for the name check."}</span>
          </label>
        </div>
        {errors.passengerId ? <span className="text-xs font-medium text-bad">{errors.passengerId}</span> : null}

        <div className="flex flex-col gap-3">
          <span className="text-[13px] font-semibold text-ink">{existing ? "" : kind === "client" ? "4. " : "3. "}Flights</span>
          <span className="text-xs text-muted">Times are local, as printed on the ticket.</span>
          {segments.map((s, i) => (
            <fieldset key={i} className="flex flex-col gap-3 rounded-[10px] border border-line p-3.5">
              <legend className="flex items-center gap-3 px-1 text-[13px] font-semibold">
                Flight {i + 1}
                {segments.length > 1 ? (
                  <button type="button" onClick={() => setSegments((all) => all.filter((_, n) => n !== i))} className="cursor-pointer text-[13px] font-semibold text-action underline" aria-label={`Remove flight ${i + 1}`}>
                    Remove
                  </button>
                ) : null}
              </legend>
              <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(140px,100%),1fr))]">
                <SegmentInput label="Flight" placeholder="KQ 512" value={s.flight} maxLength={8} onChange={(e) => setSegment(i, "flight", e.target.value)} error={errors[`${i}.flight`]} />
                <SegmentInput label="From" placeholder="ACC" value={s.from} onChange={(e) => setSegment(i, "from", e.target.value)} error={errors[`${i}.from`]} />
                <SegmentInput label="To" placeholder="NBO" value={s.to} onChange={(e) => setSegment(i, "to", e.target.value)} error={errors[`${i}.to`]} />
                <SegmentInput label="Departs" type="datetime-local" value={s.departs} onChange={(e) => setSegment(i, "departs", e.target.value)} error={errors[`${i}.departs`]} />
                <SegmentInput label="Arrives" type="datetime-local" value={s.arrives} onChange={(e) => setSegment(i, "arrives", e.target.value)} error={errors[`${i}.arrives`]} />
              </div>
            </fieldset>
          ))}
          {errors.segments ? <span className="text-xs font-medium text-bad">{errors.segments}</span> : null}
          {segments.length < MAX_SEGMENTS ? (
            <button type="button" onClick={() => setSegments((all) => [...all, emptySegment(all.at(-1)?.to || "")])} className={cn(buttonClass("secondary"), "cursor-pointer self-start")}>
              + Add flight
            </button>
          ) : null}
        </div>

        {check ? (
          <div role="status" className="flex flex-col gap-2 rounded-[10px] bg-page p-3.5 text-[13px]">
            {[check.documentCheck, check.validity].map((c) => (
              <div key={c.id} className="flex flex-wrap items-start gap-2">
                <Chip tone={RESULT[c.result][0]}>{RESULT[c.result][1]}</Chip>
                <span>
                  <b>{c.name}:</b> {c.note}
                  {c.result !== "passed" ? " The booking can still be saved." : ""}
                </span>
              </div>
            ))}
            <span className="text-xs text-muted">
              {check.domestic ? "Domestic trip: the document must be valid on the day of travel." : `Agency policy: ${choices.passportMinMonths} months left at departure. Airline and destination rules may differ.`}
            </span>
          </div>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2.5 border-t border-line-soft pt-4">
          <Link href={cancelHref} className={buttonClass("secondary")}>
            {existing ? "Discard changes" : "Cancel"}
          </Link>
          <button type="submit" disabled={pending || !person} className={cn(buttonClass("primary"), "cursor-pointer disabled:cursor-not-allowed disabled:opacity-45")}>
            {pending ? "Saving…" : existing ? "Save changes" : "Save trip"}
          </button>
        </div>
      </form>
    </Card>
  );
}
