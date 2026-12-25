import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { PersonnelStatusCard } from "@/components/dashboard-personnel-status";
import { TableSkeleton, UpcomingTravelTable } from "@/components/trips/trip-table";
import { ButtonLink, Card, CardHeader, Chip, PageHeader, Skeleton, TableWrap, rowTh, td, th } from "@/components/ui/primitives";
import { getDashboard } from "@/data/repository";
import { DOCUMENT_STATUS_LABEL } from "@/domain/documents";
import { cn, formatDate, formatLongDate, formatTime } from "@/lib/format";

export const metadata: Metadata = { title: "Home" };

// Home: summary tiles, an alert for anyone not travel ready, Personnel status, and the tables.
// The page frame appears straight away; the figures stream in when ready.
export default function DashboardPage() {
  return (
    <>
      <PageHeader
        title="Dashboard overview"
        actions={
          <>
            <ButtonLink href="/imports">Batch upload tickets</ButtonLink>
            <ButtonLink href="/clients" variant="primary">Select a client</ButtonLink>
          </>
        }
        sub={
          <Suspense fallback={<span>&nbsp;</span>}>
            <Today />
          </Suspense>
        }
      />
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </>
  );
}

// Today's date under the title.
async function Today() {
  const d = await getDashboard();
  return <>{formatLongDate(d.today)}. Times are shown in GMT.</>;
}

// One summary tile, linking to the screen it counts.
function Kpi({ label, value, sub, href, tone, icon }: { label: string; value: number; sub: string; href: string; tone?: "bad"; icon: ReactNode }) {
  const inner = (
    <>
      <span className="flex items-start gap-2.5 text-[13px] leading-snug font-medium text-muted">
        <span className={cn("grid h-8 w-8 flex-none place-items-center rounded-lg", tone === "bad" ? "bg-bad-bg text-bad" : "bg-info-bg text-info")}>{icon}</span>
        {label}
      </span>
      <span className={cn("text-[26px] leading-tight font-bold tabular-nums", tone === "bad" && "text-bad")}>{value}</span>
      <span className="text-xs text-muted">{sub}</span>
    </>
  );
  const cls = "flex flex-col gap-2.5 rounded-lg border border-line bg-white p-4 text-body no-underline";
  return <Link href={href} className={cn(cls, "hover:border-action")}>{inner}</Link>;
}

// Small outline icon for a summary tile.
const ico = (d: string) => (
  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

// The figures and tables, loaded on the server for the signed-in person.
async function DashboardContent() {
  const d = await getDashboard();
  // "1 passenger", "3 passengers".
  const n = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

  return (
    <>
      {/* Summary tiles. */}
      <section aria-label="Summary" className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
        <Kpi label="Active personnel" value={d.passengersOnFile.total} href="/passengers"
          sub={`${n(d.passengersOnFile.expatriate, "expatriate", "expatriates")}, ${d.passengersOnFile.local} local, ${n(d.passengersOnFile.walk_in, "walk-in", "walk-ins")}`}
          icon={ico("M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75")} />
        <Kpi label="Expired documents" value={d.expired.total} href="/documents?band=expired" tone="bad"
          sub={`Across ${n(d.expired.people, "person", "people")}`}
          icon={ico("M12 9v4M12 17h.01M10.3 4.2L2.8 17.5A2 2 0 004.5 20.5h15a2 2 0 001.7-3L13.7 4.2a2 2 0 00-3.4 0z")} />
        <Kpi label="Document expiry" value={d.expiringSoon.total} href="/documents"
          sub={`Expiring soon, across ${n(d.expiringSoon.people, "person", "people")}`}
          icon={ico("M12 7.5V12l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18")} />
        <Kpi label="Upcoming flights, 14 days" value={d.within14.journeys} href="/trips?view=d14"
          sub={`${n(d.within14.passengers, "person", "people")} travelling`}
          icon={ico("M2 16l20-6-20-6 4 6zM6 10h8")} />
        <Kpi label="Upcoming flights, 3 days" value={d.within3.journeys} href="/trips?view=d3"
          sub={`${n(d.within3.passengers, "person", "people")} travelling`}
          icon={ico("M3 4h18v17H3zM16 2v4M8 2v4M3 10h18")} />
      </section>

      {/* Red alert when someone departing soon is not travel ready. */}
      {d.notReadyWithin14 > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg bg-bad-bg px-3.5 py-2.5 text-bad-ink">
          <span className="min-w-60 flex-1">
            <strong>
              {n(d.notReadyWithin14, "passenger departing", "passengers departing")} within the next 14 days {d.notReadyWithin14 === 1 ? "is" : "are"} not travel ready.
            </strong>{" "}
            Bookings stay in place. Resolve the failed checks before departure.
          </span>
          <ButtonLink href="/trips?view=d14" size="sm">Review flights</ButtonLink>
        </div>
      )}

      <PersonnelStatusCard rows={d.personnel} uncategorised={d.uncategorised} />

      {/* Trips in the next 14 days, with readiness pills. */}
      <Card className="flex flex-col">
        <CardHeader title="Upcoming flights">
          <div className="flex flex-wrap gap-1.5">
            <ButtonLink href="/trips?view=d3" size="sm">Within 3 days</ButtonLink>
            <ButtonLink href="/trips?view=d14" size="sm">Within 14 days</ButtonLink>
            <ButtonLink href="/trips?view=upcoming" size="sm">All upcoming</ButtonLink>
          </div>
        </CardHeader>
        {d.upcoming.length ? (
          <UpcomingTravelTable rows={d.upcoming} />
        ) : (
          <p className="px-4 pb-6 text-center text-muted">Nobody is travelling in the next 14 days.</p>
        )}
      </Card>

      {/* Expired documents, visas and permits, and those expiring soon. */}
      <Card className="flex flex-col">
        <CardHeader title="Documents requiring attention" />
        {d.documentAlerts.length ? (
          <TableWrap label="Documents requiring attention">
            <thead>
              <tr>
                <th scope="col" className={cn(th, "w-[22%]")}>Name</th>
                <th scope="col" className={cn(th, "w-[26%]")}>Company</th>
                <th scope="col" className={cn(th, "w-[16%]")}>Document</th>
                <th scope="col" className={cn(th, "w-[16%]")}>Expires</th>
                <th scope="col" className={cn(th, "w-[20%]")}>Status</th>
              </tr>
            </thead>
            <tbody>
              {d.documentAlerts.map((a) => (
                <tr key={a.id} className="group">
                  <th scope="row" className={rowTh}>
                    <Link href={`/${a.isCustomer ? "customers" : "passengers"}/${a.passengerId}`} className="text-ink no-underline hover:text-action hover:underline">{a.passengerName}</Link>
                  </th>
                  <td className={td}>{a.account}</td>
                  <td className={td}>{a.documentType}</td>
                  <td className={td}>{formatDate(a.expiresOn)}</td>
                  <td className={td}><Chip tone={a.status === "expired" ? "bad" : "warn"}>{DOCUMENT_STATUS_LABEL[a.status]}</Chip></td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        ) : (
          <p className="px-4 pb-6 text-center text-muted">No documents have expired or expire soon.</p>
        )}
      </Card>

      {/* Clients with problems, and uploads waiting for verification, side by side on wide screens. */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <Card className="flex flex-col">
          <CardHeader title="Clients with document issues" />
          {d.clientsWithIssues.length ? (
            <TableWrap label="Clients with document issues">
              <thead>
                <tr>
                  <th scope="col" className={cn(th, "w-[70%]")}>Client</th>
                  <th scope="col" className={cn(th, "w-[30%] text-right")}>Document issues</th>
                </tr>
              </thead>
              <tbody>
                {d.clientsWithIssues.map((c) => (
                  <tr key={c.client} className="group">
                    <th scope="row" className={rowTh}>{c.client}</th>
                    <td className={cn(td, "text-right font-semibold")}>{c.issues}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          ) : (
            <p className="px-4 pb-6 text-center text-muted">No client has document issues.</p>
          )}
        </Card>

        <Card className="flex flex-col">
          <CardHeader title="Waiting for verification" />
          {d.waitingVerification.length ? (
            <TableWrap label="Waiting for verification">
              <thead>
                <tr>
                  <th scope="col" className={cn(th, "w-[60%]")}>Document</th>
                  <th scope="col" className={cn(th, "w-[40%]")}>Uploaded</th>
                </tr>
              </thead>
              <tbody>
                {d.waitingVerification.map((w) => (
                  <tr key={w.id} className="group">
                    <th scope="row" className={rowTh}>
                      {w.title}
                      <div className="text-xs font-normal text-muted">{w.account}</div>
                    </th>
                    <td className={td}>{formatDate(w.uploadedAt)}, {formatTime(w.uploadedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </TableWrap>
          ) : (
            <p className="px-4 pb-6 text-center text-muted">Nothing is waiting for verification.</p>
          )}
        </Card>
      </div>
    </>
  );
}

// Grey placeholders in the shape of the dashboard while it loads.
function DashboardSkeleton() {
  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex flex-col gap-3 rounded-lg border border-line bg-white p-4">
            <Skeleton className="w-3/4" />
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="w-2/3" />
          </div>
        ))}
      </div>
      <Card>
        <CardHeader title="Upcoming flights" />
        <TableSkeleton label="Loading upcoming flights" />
      </Card>
    </>
  );
}
