import Link from "next/link";
import { ReadinessPill } from "@/components/readiness/readiness-pill";
import { Skeleton, TableWrap, rowTh, td, th } from "@/components/ui/primitives";
import type { TripRow } from "@/data/views";
import { cn, formatDateTime } from "@/lib/format";

// Labels for booking status.
const STATUS = { booked: "Booked", completed: "Completed", cancelled: "Cancelled" } as const;

// Readiness cell: the pill for booked trips, "Not needed" for past or cancelled ones.
const hasLeft = (r: TripRow) => r.status === "booked" && r.daysToDeparture < 0;

function Readiness({ row }: { row: TripRow }) {
  if (!row.readiness) return <span className="text-[13px] text-muted">Not needed</span>;
  return <ReadinessPill passengerName={row.passengerName} route={row.route} departsAt={row.departsAt} readiness={row.readiness} />;
}

/** Upcoming flights on Home. */
export function UpcomingTravelTable({ rows }: { rows: TripRow[] }) {
  return (
    <TableWrap label="Upcoming flights">
      <thead>
        <tr>
          <th scope="col" className={cn(th, "w-[18%]")}>Passenger</th>
          <th scope="col" className={cn(th, "w-[18%]")}>Company</th>
          <th scope="col" className={cn(th, "w-[12%]")}>Route</th>
          <th scope="col" className={cn(th, "w-[14%]")}>Departure</th>
          <th scope="col" className={cn(th, "w-[14%]")}>Arrives</th>
          <th scope="col" className={cn(th, "w-[8%] text-right")}>Days to departure</th>
          <th scope="col" className={cn(th, "w-[16%]")}>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="group">
            <th scope="row" className={rowTh}>{r.passengerName}</th>
            <td className={td}>{r.account}</td>
            <td className={td}>{r.route}{r.domestic ? " (domestic)" : ""}</td>
            <td className={td}>{formatDateTime(r.departsAt)}</td>
            <td className={td}>{formatDateTime(r.arrivesAt)}</td>
            <td className={cn(td, "text-right", r.daysToDeparture <= 3 && "font-bold text-bad")}>{r.daysToDeparture}</td>
            <td className={td}><Readiness row={r} /></td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

/** Full trips list. */
export function TripsTable({ rows }: { rows: TripRow[] }) {
  return (
    <TableWrap label="Travel">
      <thead>
        <tr>
          <th scope="col" className={cn(th, "w-[17%]")}>Passenger</th>
          <th scope="col" className={cn(th, "w-[16%]")}>Company</th>
          <th scope="col" className={cn(th, "w-[15%]")}>Route</th>
          <th scope="col" className={cn(th, "w-[14%]")}>Departs</th>
          <th scope="col" className={cn(th, "w-[8%] text-right")}>Days to departure</th>
          <th scope="col" className={cn(th, "w-[12%]")}>Status</th>
          <th scope="col" className={cn(th, "w-[18%]")}>Travel readiness</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="group">
            <th scope="row" className={rowTh}>{r.passengerName}</th>
            <td className={td}>{r.account}</td>
            <td className={td}>
              <div className="flex flex-col gap-0.5">
                <strong className="font-semibold">{r.route}</strong>
                <span className="text-xs text-muted">{r.flight}</span>
                {r.status === "booked" && !hasLeft(r) ? (
                  <Link href={`/trips/${r.id}`} className="text-xs font-semibold" aria-label={`Change or cancel trip ${r.route} for ${r.passengerName}`}>
                    Change or cancel
                  </Link>
                ) : null}
              </div>
            </td>
            <td className={td}>{formatDateTime(r.departsAt)}</td>
            <td className={cn(td, "text-right font-bold", r.status === "booked" && !hasLeft(r) && r.daysToDeparture <= 3 ? "text-bad" : "text-body")}>
              {r.status === "booked" && !hasLeft(r) ? r.daysToDeparture : <span aria-label="Not applicable">—</span>}
            </td>
            <td className={td}>
              <span className={cn("inline-flex rounded-md px-2 py-0.5 text-xs font-semibold", r.status === "cancelled" ? "bg-bad-bg text-bad" : "bg-na-bg text-na")}>
                {hasLeft(r) ? "Departed" : STATUS[r.status]}
              </span>
            </td>
            <td className={td}><Readiness row={r} /></td>
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

/** Loading state: grey placeholder rows in the table's shape. */
export function TableSkeleton({ rows = 5, label }: { rows?: number; label: string }) {
  return (
    <div aria-busy="true" aria-label={label} className="flex flex-col">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex gap-6 border-b border-line-soft px-3.5 py-4 last:border-b-0">
          <Skeleton className="w-1/5" />
          <Skeleton className="w-1/5" />
          <Skeleton className="w-1/6" />
          <Skeleton className="w-1/6" />
          <Skeleton className="w-1/8" />
        </div>
      ))}
    </div>
  );
}
