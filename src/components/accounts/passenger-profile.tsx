import Link from "next/link";
import type { ReactNode } from "react";
import { ReadinessPill } from "@/components/readiness/readiness-pill";
import { ButtonLink, Card, CardHeader, Chip, TableWrap, rowTh, td, th } from "@/components/ui/primitives";
import type { PassengerDetail } from "@/data/account-views";
import type { TripRow } from "@/data/views";
import { DOCUMENT_STATUS_LABEL } from "@/domain/documents";
import { cn, formatDate, formatDateTime, formatTime } from "@/lib/format";
import { BackLink, Breadcrumb, ProfileChip } from "./account-ui";
import { CategoryLabel, StatusChip, basisText } from "./category-ui";
import { EntryDocuments } from "./entry-documents";
import { DeleteDocumentButton, DeletePassengerButton, ReopenButton } from "./delete-controls";
import { PersonalDetails } from "./personal-details";

/**
 * The whole passenger or customer profile: header, personal details, upcoming trips,
 * documents, trip history and notifications. The same layout serves both, as in the design.
 */
export function PassengerProfile({ p }: { p: PassengerDetail }) {
  // Where "Back" goes and what the breadcrumb shows.
  const back = p.client ? { href: `/clients/${p.client.id}`, label: `Back to ${p.client.name}` } : { href: "/customers", label: "Back to walk-ins" };
  const trail = p.client
    ? [{ label: "Clients", href: "/clients" }, { label: p.client.name, href: `/clients/${p.client.id}` }, { label: "Personnel", href: "/passengers" }, { label: p.fullName }]
    : [{ label: "Walk-ins", href: "/customers" }, { label: p.fullName }];

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <BackLink href={back.href}>{back.label}</BackLink>
          <Breadcrumb trail={trail} />
          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-bold">{p.fullName}</h1>
            <span className="flex flex-wrap items-center gap-1.5">
              {p.client ? <Chip tone="co">{p.client.name}</Chip> : null}
              <span className="text-[13px] font-semibold">
                <CategoryLabel category={p.isCustomer ? "walk_in" : p.category} />
              </span>
              <ProfileChip closed={Boolean(p.closed)} long />
            </span>
            {p.whereabouts ? (
              <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                <StatusChip status={p.whereabouts.status} />
                {basisText(p.whereabouts)}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {p.canDelete ? (
            <DeletePassengerButton passengerId={p.id} name={p.fullName} documents={p.documents.length} trips={p.upcoming.length + p.history.length} backTo={back.href} />
          ) : null}
          {p.closed && p.isStaffAdmin ? <ReopenButton passengerId={p.id} /> : null}
          {p.closed ? <ComingSoon label="Upload document" /> : <ButtonLink href={`/intake?passenger=${p.id}`}>Upload document</ButtonLink>}
          {p.closed ? (
            <ComingSoon label="Add ticket" primary />
          ) : (
            <ButtonLink href={`/trips?new=1&passenger=${p.id}&from=profile`} variant="primary">
              Add ticket
            </ButtonLink>
          )}
        </div>
      </header>

      <div className="grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))]">
        <PersonalDetails p={p} upcomingTrips={p.upcoming.length} />
        <Card className="flex flex-col">
          <CardHeader title="Upcoming flights" />
          <div className="flex flex-col gap-2.5 px-4 pb-4">
            {p.upcoming.length ? p.upcoming.map((t) => <TripCard key={t.id} trip={t} name={p.fullName} />) : <p className="text-muted">No upcoming flights booked.</p>}
          </div>
        </Card>
      </div>

      <Documents rows={p.documents} passengerId={p.id} canDelete={p.canDelete} />

      <EntryDocuments rows={p.entryDocuments} passengerId={p.id} canDelete={p.canDelete} closed={Boolean(p.closed)} />

      <div className="grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr))]">
        <TripHistory rows={p.history} showClient={Boolean(p.client)} />
        <Card className="flex flex-col">
          <CardHeader title="Notification history" />
          <p className="px-4 pb-4 text-muted">No reminders sent yet. Reminders arrive with the Reminders screen.</p>
        </Card>
      </div>
    </>
  );
}

/** A button that cannot be used here (for example on a closed profile): visible, but clearly unavailable. */
export function ComingSoon({ label, primary }: { label: string; primary?: boolean }) {
  return (
    <span
      aria-disabled="true"
      title="Not available for a closed profile"
      className={cn(
        "inline-flex min-h-10 cursor-not-allowed items-center rounded-lg border px-3.5 text-sm font-semibold opacity-50",
        primary ? "border-action bg-action text-white" : "border-field bg-white text-body",
      )}
    >
      {label}
    </span>
  );
}

// "Tue 22 Dec 2026, 13:20 to 21:05"
function journeyTimes(t: TripRow) {
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "Africa/Accra" }).format(new Date(t.departsAt));
  return `${day} ${formatDate(t.departsAt)}, ${formatTime(t.departsAt)} to ${formatTime(t.arrivesAt)}`;
}

/** One upcoming trip: route, readiness, times and the deciding check's note. */
function TripCard({ trip, name }: { trip: TripRow; name: string }) {
  const validity = trip.readiness?.checks.find((c) => c.id === "validity");
  const tone = trip.readiness?.key === "ready" ? "bg-page" : trip.readiness?.key === "not_ready" ? "bg-bad-bg text-bad-ink" : "bg-warn-bg text-[#5C3300]";
  return (
    <div className="flex flex-col gap-2.5 rounded-[10px] border border-line p-3.5">
      <div className="flex flex-wrap justify-between gap-2">
        <strong className="text-lg font-semibold">{trip.route}</strong>
        {trip.readiness ? <ReadinessPill passengerName={name} route={trip.route} departsAt={trip.departsAt} readiness={trip.readiness} /> : null}
      </div>
      <div className="text-[13px] text-muted">
        {trip.flight}. {journeyTimes(trip)}
        {trip.domestic ? ". Domestic" : ""}
      </div>
      {validity ? <div className={cn("rounded-lg px-2.5 py-2 text-[13px]", tone)}>{validity.note}</div> : null}
      <Link href={`/trips/${trip.id}?from=profile`} className="self-start text-[13px] font-semibold" aria-label={`Change or cancel trip ${trip.route}`}>
        Change or cancel
      </Link>
    </div>
  );
}

// Chip colour for each document status.
const DOC_TONE = { valid: "ok", expiring_soon: "warn", expired: "bad", not_verified: "na" } as const;

/** Travel documents on file. Numbers are not shown here; they stay locked away in the database. */
function Documents({ rows, passengerId, canDelete }: { rows: PassengerDetail["documents"]; passengerId: string; canDelete: boolean }) {
  return (
    <Card className="flex flex-col">
      <CardHeader title="Passport and Ghana Card">
        <span className="text-[13px] text-muted">Previous documents are retained as superseded records</span>
      </CardHeader>
      {rows.length ? (
        <TableWrap label="Passport and Ghana Card">
          <thead>
            <tr>
              <th scope="col" className={cn(th, "w-[22%]")}>Type</th>
              <th scope="col" className={cn(th, "w-[22%]")}>Uploaded</th>
              <th scope="col" className={cn(th, "w-[22%]")}>Expires</th>
              <th scope="col" className={cn(th, "w-[18%]")}>Status</th>
              <th scope="col" className={th}>
                <span className="sr-only">File and actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id} className="group">
                <th scope="row" className={rowTh}>{d.type}</th>
                <td className={td}>{formatDateTime(d.uploadedAt)}</td>
                <td className={cn(td, !d.expiresOn && "text-muted")}>{d.expiresOn ? formatDate(d.expiresOn) : "Not read yet"}</td>
                <td className={td}>
                  <Chip tone={DOC_TONE[d.status]}>{DOCUMENT_STATUS_LABEL[d.status]}</Chip>
                </td>
                <td className={cn(td, "whitespace-nowrap text-right")}>
                  <span className="inline-flex items-center gap-2">
                    <a href={`/documents/${d.id}/file`} target="_blank" rel="noopener noreferrer" className="text-[13px] font-semibold" aria-label={`Open the ${d.type} file (opens in a new tab)`}>
                      Open file
                    </a>
                    {canDelete ? <DeleteDocumentButton documentId={d.id} passengerId={passengerId} label={d.type} /> : null}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <Empty>No passport or Ghana Card on file yet.</Empty>
      )}
    </Card>
  );
}

// Labels and chip colours for past trips.
const HISTORY = { booked: ["Departed", "na"], completed: ["Completed", "na"], cancelled: ["Cancelled", "bad"] } as const;

/** Completed, cancelled and past trips, newest first. */
function TripHistory({ rows, showClient }: { rows: TripRow[]; showClient: boolean }) {
  return (
    <Card className="flex flex-col">
      <CardHeader title="Travel history" />
      {rows.length ? (
        <TableWrap label="Travel history">
          <thead>
            <tr>
              <th scope="col" className={cn(th, "w-[34%]")}>Route</th>
              <th scope="col" className={cn(th, "w-[26%]")}>Date</th>
              {showClient ? <th scope="col" className={cn(th, "w-[22%]")}>Client</th> : null}
              <th scope="col" className={cn(th, "w-[18%]")}>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="group">
                <th scope="row" className={rowTh}>{t.route}</th>
                <td className={td}>{formatDate(t.departsAt)}</td>
                {showClient ? <td className={td}>{t.account}</td> : null}
                <td className={td}>
                  <Chip tone={HISTORY[t.status][1]}>{HISTORY[t.status][0]}</Chip>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <Empty>No past trips yet.</Empty>
      )}
    </Card>
  );
}

// Grey message for an empty table.
export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 pb-5 text-muted">{children}</p>;
}
