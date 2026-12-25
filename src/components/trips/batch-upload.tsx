"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ComponentProps } from "react";
import { inputClass } from "@/components/accounts/account-ui";
import { Card, Chip, buttonClass, type Tone } from "@/components/ui/primitives";
import type { TripChoices } from "@/data/trip-views";
import { MAX_BATCH, isSimilarName, nameKey, readItinerary, splitIntoTrips, type Itinerary } from "@/domain/itinerary";
import { MAX_SEGMENTS, routeOf, segmentProblems, type Segment } from "@/domain/trips";
import { cn, formatDate } from "@/lib/format";
import { importBookings } from "@/server/trips/actions";

const MAX_BYTES = 10 * 1024 * 1024;

interface Person {
  id: string;
  name: string;
  group: string;
  isCustomer: boolean;
}

// One uploaded file, from reading to saved.
interface Ticket {
  key: string;
  fileName: string;
  /** Why the file could not be used. */
  problem?: string;
  booking?: Itinerary;
  trips: { include: boolean; segments: Segment[] }[];
  /** Staff's own choice of person; otherwise the name match decides. */
  chosenId?: string;
  /** Staff confirmed they added the flights the system could not read. */
  unreadDone?: boolean;
  error?: string;
  fields?: Record<string, string>;
  saved?: { count: number; person: Person };
}

type State = "saved" | "unreadable" | "attention" | "ready";
const STATE: Record<State, [Tone, string]> = { saved: ["ok", "Saved"], unreadable: ["bad", "Not read"], attention: ["warn", "Needs attention"], ready: ["info", "Ready to save"] };

// Everything the screen needs to know about one ticket, worked out from its state.
function assess(ticket: Ticket, people: Person[]) {
  const name = ticket.booking?.name ?? "";
  const matches = name ? people.filter((p) => nameKey(p.name) === nameKey(name)) : [];
  const similar = name && !matches.length ? people.filter((p) => isSimilarName(p.name, name)) : [];
  const personId = ticket.chosenId ?? (matches.length === 1 ? matches[0].id : "");
  const person = people.find((p) => p.id === personId);
  const included = ticket.trips.flatMap((t, n) => (t.include ? [{ n, segments: t.segments }] : []));
  const problems = included.map((t) => segmentProblems(t.segments));
  const unread = Boolean(ticket.booking?.unread.length) && !ticket.unreadDone;
  const flightsOk = included.length > 0 && problems.every((p) => !Object.keys(p).length) && !unread;
  const state: State = ticket.saved ? "saved" : ticket.problem ? "unreadable" : person && flightsOk && !ticket.error ? "ready" : "attention";
  const reason = !person ? (matches.length > 1 ? "Two or more people have this name" : similar.length ? "Check who is travelling" : "Nobody on file has this name") : unread ? "A flight could not be read" : !included.length ? "No trip chosen" : !flightsOk ? "A flight needs fixing" : ticket.error;
  return { matches, similar, person, included, problems, unread, flightsOk, state, reason };
}

/**
 * Batch upload tickets: staff choose several itinerary PDFs at once. The system reads each one in the
 * browser, finds the person, and makes one trip per direction. Tickets that read cleanly are saved
 * together with one click; the rest wait, open, for staff to fix. Nothing is saved unchecked.
 */
export function BatchUpload({ choices }: { choices: TripChoices }) {
  const router = useRouter();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [reading, setReading] = useState(0);
  const [notice, setNotice] = useState("");
  const [dragging, setDragging] = useState(false);
  const [saving, startSaving] = useTransition();

  const people: Person[] = useMemo(
    () => [
      ...choices.clients.flatMap((c) => c.passengers.map((p) => ({ id: p.id, name: p.name, group: c.name, isCustomer: false }))),
      ...choices.customers.map((p) => ({ id: p.id, name: p.name, group: "Walk-ins", isCustomer: true })),
    ],
    [choices],
  );
  const assessed = tickets.map((ticket) => ({ ticket, ...assess(ticket, people) }));
  const ready = assessed.filter((a) => a.state === "ready");
  const count = (s: State) => assessed.filter((a) => a.state === s).length;
  const update = (key: string, change: (t: Ticket) => Ticket) => setTickets((all) => all.map((t) => (t.key === key ? change(t) : t)));

  // Reads the chosen files one after the other and adds each to the list as it is done.
  async function addFiles(list: File[]) {
    setNotice("");
    const known = new Set(tickets.map((t) => t.key));
    const fresh = list.filter((f) => !known.has(`${f.name}-${f.size}`));
    const room = MAX_BATCH - tickets.length;
    const files = fresh.slice(0, room);
    if (fresh.length > room) setNotice(`Up to ${MAX_BATCH} tickets at a time. ${fresh.length - room} left out: save these first, then add the rest.`);
    else if (fresh.length < list.length) setNotice("A file already in the list was not added again.");
    setReading(files.length);
    for (const file of files) {
      const ticket = await readTicket(file);
      setTickets((all) => [...all, ticket]);
      setReading((n) => n - 1);
    }
  }

  // Saves the given tickets. Each gets its own result, so one problem never blocks the rest.
  function save(which: typeof ready) {
    startSaving(async () => {
      let results: Awaited<ReturnType<typeof importBookings>> = [];
      try {
        results = await importBookings(which.map((a) => ({ key: a.ticket.key, passengerId: a.person!.id, ticketName: a.ticket.booking!.name, trips: a.included.map((t) => t.segments) })));
      } catch {
        // Falls through: every ticket is told it was not confirmed.
      }
      for (const a of which) {
        const r = results.find((x) => x.key === a.ticket.key);
        update(a.ticket.key, (t) =>
          !r
            ? { ...t, error: "This could not be confirmed as saved. Check your connection, then try again: a trip already saved is not added twice." }
            : "saved" in r
              ? { ...t, saved: { count: r.saved, person: a.person! }, error: undefined, fields: undefined }
              : { ...t, error: r.error, fields: r.fields },
        );
      }
    });
  }

  return (
    <>
      <Card
        className={cn("flex flex-col items-center gap-3 border-[1.5px] border-dashed p-7 text-center", dragging ? "border-action bg-info-bg" : "border-field")}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!reading) void addFiles([...e.dataTransfer.files]);
        }}
      >
        <h2 className="text-lg font-semibold">{tickets.length ? "Add more tickets" : "Upload tickets"}</h2>
        <p className="max-w-[60ch] text-[13px] leading-normal text-muted">
          Choose or drag in up to {MAX_BATCH} itinerary PDFs from the booking system, one person in each. The system reads the flights and matches them to personnel. You check them before they are saved.
        </p>
        <label className={cn(buttonClass("primary"), "cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-action", reading > 0 && "pointer-events-none opacity-60")}>
          {reading ? `Reading, ${reading} left…` : "Choose PDFs"}
          <input
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="sr-only"
            disabled={reading > 0}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length) void addFiles(files);
            }}
          />
        </label>
        {notice ? <p role="status" className="text-[13px] font-semibold text-warn">{notice}</p> : null}
        <p className="text-xs text-muted">Files are read on this computer and are not stored. No PDF? Use <Link href="/trips?new=1">manual entry</Link>.</p>
      </Card>

      {tickets.length ? (
        <Card className="flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
              <strong className="text-base text-ink">{tickets.length === 1 ? "1 ticket" : `${tickets.length} tickets`}</strong>
              <span>{count("ready")} ready</span>
              <span className={cn(count("attention") > 0 && "font-semibold text-warn")}>{count("attention")} need attention</span>
              {count("unreadable") ? <span className="font-semibold text-bad">{count("unreadable")} not read</span> : null}
              {count("saved") ? <span className="font-semibold text-ok">{count("saved")} saved</span> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {count("attention") ? (
                <button type="button" onClick={() => router.refresh()} className={cn(buttonClass("secondary"), "cursor-pointer")} title="Looks again for people you have just added">
                  Check names again
                </button>
              ) : null}
              <button type="button" disabled={!ready.length || saving || reading > 0} onClick={() => save(ready)} className={cn(buttonClass("primary"), "cursor-pointer disabled:cursor-not-allowed disabled:opacity-45")}>
                {saving ? "Saving…" : ready.length > 1 ? `Save all ${ready.length} ready` : "Save ready ticket"}
              </button>
            </div>
          </div>
          <ul className="flex flex-col divide-y divide-line-soft">
            {assessed.map((a) => (
              <TicketRow
                key={a.ticket.key}
                a={a}
                people={people}
                open={openKey === a.ticket.key}
                onToggle={() => setOpenKey((k) => (k === a.ticket.key ? null : a.ticket.key))}
                onChange={(change) => update(a.ticket.key, change)}
                onRemove={() => setTickets((all) => all.filter((t) => t.key !== a.ticket.key))}
                saving={saving}
              />
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}

// Reads one file into a ticket. Every failure becomes a plain message on that ticket only.
async function readTicket(file: File): Promise<Ticket> {
  const base = { key: `${file.name}-${file.size}`, fileName: file.name, trips: [] };
  if (!file.name.toLowerCase().endsWith(".pdf")) return { ...base, problem: "Not a PDF file." };
  if (file.size > MAX_BYTES) return { ...base, problem: "Larger than 10 MB." };
  try {
    const { pdfTextItems } = await import("@/lib/ocr/pdf-text");
    const items = await pdfTextItems(file);
    const booking = readItinerary(items);
    if (!booking) return { ...base, problem: items.length ? "Not an itinerary from the booking system." : "No text inside: it may be a scan. Use manual entry." };
    return { ...base, booking, trips: splitIntoTrips(booking.segments).map((segments) => ({ include: true, segments })) };
  } catch {
    return { ...base, problem: "Damaged or password-protected." };
  }
}

type Assessed = ReturnType<typeof assess> & { ticket: Ticket };

// One ticket in the list. Opens to show and correct who is travelling and every flight.
function TicketRow({ a, people, open, onToggle, onChange, onRemove, saving }: { a: Assessed; people: Person[]; open: boolean; onToggle: () => void; onChange: (change: (t: Ticket) => Ticket) => void; onRemove: () => void; saving: boolean }) {
  const { ticket, state } = a;
  const [tone, label] = STATE[state];
  // Any correction clears the last save error, so the ticket can be tried again.
  const edit = (change: Partial<Ticket>) => onChange((t) => ({ ...t, ...change, error: undefined, fields: undefined }));

  return (
    <li className="flex flex-col">
      <div className="grid items-center gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[1.3fr_1.2fr_1fr_150px]">
        <span className="flex min-w-0 flex-col gap-0.5">
          <strong className="text-sm text-ink">{ticket.saved?.person.name ?? a.person?.name ?? ticket.booking?.bookingName ?? ticket.fileName}</strong>
          <span className="text-xs break-all text-muted">
            {a.person ? `${a.person.group} · ` : ""}
            {ticket.fileName}
          </span>
        </span>
        <span className="flex min-w-0 flex-col gap-0.5 text-[13px]">
          {ticket.trips.map((t, n) => (
            <span key={n} className={cn(!t.include && "text-muted line-through")}>
              {routeOf(t.segments)}
              {t.segments[0]?.departs ? `, ${formatDate(`${t.segments[0].departs}:00Z`)}` : ""}
            </span>
          ))}
          {ticket.problem ? <span className="text-bad">{ticket.problem}</span> : null}
        </span>
        <span className="flex min-w-0 flex-col items-start gap-1">
          <Chip tone={tone}>{label}</Chip>
          {state === "attention" && a.reason ? <span className="max-w-[260px] text-xs text-warn">{a.reason}</span> : null}
        </span>
        <span className="flex items-center gap-2 md:justify-end">
          {ticket.saved ? (
            <Link href={`/${ticket.saved.person.isCustomer ? "customers" : "passengers"}/${ticket.saved.person.id}`} className="text-[13px] font-semibold">
              Open profile
            </Link>
          ) : (
            <>
              {ticket.booking ? (
                <button type="button" aria-expanded={open} onClick={onToggle} className={cn(buttonClass("secondary", "sm"), "cursor-pointer")}>
                  {open ? "Close" : state === "attention" ? "Fix" : "Check"}
                </button>
              ) : null}
              <button type="button" onClick={onRemove} disabled={saving} aria-label={`Remove ${ticket.fileName} from the list`} className="cursor-pointer text-[13px] font-semibold text-action underline disabled:opacity-45">
                Remove
              </button>
            </>
          )}
        </span>
      </div>
      {open && ticket.booking && !ticket.saved ? <TicketEditor a={a} booking={ticket.booking} people={people} edit={edit} onChange={onChange} /> : null}
    </li>
  );
}

function TicketEditor({ a, booking, people, edit, onChange }: { a: Assessed; booking: Itinerary; people: Person[]; edit: (change: Partial<Ticket>) => void; onChange: (change: (t: Ticket) => Ticket) => void }) {
  const { ticket } = a;
  const setSegments = (n: number, change: (s: Segment[]) => Segment[]) =>
    onChange((t) => ({ ...t, error: undefined, fields: undefined, trips: t.trips.map((x, m) => (m === n ? { ...x, segments: change(x.segments) } : x)) }));
  const setFlight = (n: number, i: number, key: keyof Segment, value: string) =>
    setSegments(n, (all) => all.map((s, m) => (m !== i ? s : { ...s, [key]: key === "from" || key === "to" ? value.toUpperCase().slice(0, 3) : key === "flight" ? value.toUpperCase() : value })));

  return (
    <div className="flex flex-col gap-4 border-t border-line-soft bg-page p-4">
      {ticket.error ? (
        <p role="alert" className="rounded-lg bg-bad-bg px-3.5 py-2.5 text-[13px] text-bad-ink">
          {ticket.error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <span className="flex flex-col gap-1 text-[13px]">
          <span className="text-muted">Name on the ticket</span>
          <strong className="text-sm text-ink">{booking.bookingName}</strong>
          {booking.reservationCode ? <span className="text-xs text-muted">Reservation {booking.reservationCode}</span> : null}
        </span>
        <label className="flex w-full max-w-sm flex-col gap-1.5 text-[13px] font-semibold text-ink">
          Who is travelling
          <select className={inputClass} value={a.person?.id ?? ""} onChange={(e) => edit({ chosenId: e.target.value })} aria-invalid={a.person ? undefined : true}>
            <option value="">Choose…</option>
            {[...new Set(people.map((p) => p.group))].map((group) => (
              <optgroup key={group} label={group}>
                {people.filter((p) => p.group === group).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
      </div>
      {!a.person ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px]">
          {a.similar.length ? (
            <>
              <span className="text-muted">Did you mean</span>
              {a.similar.slice(0, 4).map((p) => (
                <button key={p.id} type="button" onClick={() => edit({ chosenId: p.id })} className={cn(buttonClass("secondary", "sm"), "cursor-pointer")}>
                  {p.name}, {p.group}
                </button>
              ))}
            </>
          ) : a.matches.length > 1 ? (
            <span className="text-warn">{a.matches.length} people have this name. Choose the right one above.</span>
          ) : (
            <span className="text-warn">
              Nobody on file has this name. Add them from <Link href="/clients" target="_blank">their client</Link> or as <Link href="/customers/new" target="_blank">a walk-in</Link> (opens a new tab), then use Check names again.
            </span>
          )}
        </div>
      ) : null}

      {booking.unread.length ? (
        <label className="flex items-start gap-2.5 rounded-lg bg-warn-bg px-3.5 py-2.5 text-[13px] text-warn">
          <input type="checkbox" checked={ticket.unreadDone ?? false} onChange={(e) => edit({ unreadDone: e.target.checked })} className="mt-0.5 h-4 w-4 accent-action" />
          <span>
            Flight {booking.unread.join(", ")} in this PDF could not be read. Add it below with Add flight, then tick this box.
          </span>
        </label>
      ) : null}

      {ticket.trips.map((trip, n) => {
        const at = a.included.findIndex((x) => x.n === n);
        const server = Object.fromEntries(Object.entries(ticket.fields ?? {}).filter(([k]) => k.startsWith(`${at}.`)).map(([k, v]) => [k.slice(String(at).length + 1), v]));
        const errors: Record<string, string> = at >= 0 ? { ...a.problems[at], ...server } : {};
        return (
          <section key={n} aria-label={`Trip ${n + 1}`} className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                Trip {n + 1}: {routeOf(trip.segments)}
              </h3>
              <label className="flex items-center gap-2 text-[13px] font-semibold">
                <input type="checkbox" checked={trip.include} onChange={(e) => edit({ trips: ticket.trips.map((x, m) => (m === n ? { ...x, include: e.target.checked } : x)) })} className="h-4 w-4 accent-action" />
                Save this trip
              </label>
            </div>
            {trip.include ? (
              <>
                {trip.segments.map((s, i) => (
                  <fieldset key={i} className="flex flex-col gap-2 border-t border-line-soft pt-3">
                    <legend className="sr-only">Flight {i + 1}</legend>
                    <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(120px,100%),1fr))]">
                      <FlightInput label="Flight" value={s.flight} maxLength={8} onChange={(e) => setFlight(n, i, "flight", e.target.value)} error={errors[`${i}.flight`]} />
                      <FlightInput label="From" value={s.from} onChange={(e) => setFlight(n, i, "from", e.target.value)} error={errors[`${i}.from`]} />
                      <FlightInput label="To" value={s.to} onChange={(e) => setFlight(n, i, "to", e.target.value)} error={errors[`${i}.to`]} />
                      <FlightInput label="Departs" type="datetime-local" value={s.departs} onChange={(e) => setFlight(n, i, "departs", e.target.value)} error={errors[`${i}.departs`]} />
                      <FlightInput label="Arrives" type="datetime-local" value={s.arrives} onChange={(e) => setFlight(n, i, "arrives", e.target.value)} error={errors[`${i}.arrives`]} />
                    </div>
                    {trip.segments.length > 1 ? (
                      <button type="button" onClick={() => setSegments(n, (all) => all.filter((_, m) => m !== i))} aria-label={`Remove flight ${i + 1} of trip ${n + 1}`} className="cursor-pointer self-start text-xs font-semibold text-action underline">
                        Remove flight
                      </button>
                    ) : null}
                  </fieldset>
                ))}
                {errors.segments ? <span className="text-xs font-medium text-bad">{errors.segments}</span> : null}
                {trip.segments.length < MAX_SEGMENTS ? (
                  <button type="button" onClick={() => setSegments(n, (all) => [...all, { flight: "", from: all.at(-1)?.to ?? "", to: "", departs: "", arrives: "" }])} className={cn(buttonClass("secondary", "sm"), "cursor-pointer self-start")}>
                    Add flight
                  </button>
                ) : null}
              </>
            ) : null}
          </section>
        );
      })}
      <p className="text-xs text-muted">Times are local, as printed on the ticket.</p>
    </div>
  );
}

// One small labelled box inside a flight.
function FlightInput({ label, error, ...input }: { label: string; error?: string } & ComponentProps<"input">) {
  return (
    <label className="flex flex-col gap-1 text-xs font-semibold text-ink">
      {label}
      <input {...input} aria-invalid={error ? true : undefined} className={inputClass} />
      {error ? <span className="font-medium text-bad">{error}</span> : null}
    </label>
  );
}
