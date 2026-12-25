import Link from "next/link";
import { TableWrap, rowTh, td, th } from "@/components/ui/primitives";
import type { PassengerRow } from "@/data/account-views";
import { cn, formatDate } from "@/lib/format";
import { DocStatusChip, ProfileChip } from "./account-ui";
import { CategoryLabel } from "./category-ui";

// Which extra columns a table shows. The Passengers page shows the client; Customers shows phone and trip count.
type Column = "client" | "category" | "nationality" | "phone" | "trips" | "profile";

// Where a row links to: customers and client passengers have their own pages.
export const profileHref = (r: { id: string; isCustomer: boolean }) => (r.isCustomer ? `/customers/${r.id}` : `/passengers/${r.id}`);

/** "Passport, expires 03 Apr 2027", or a grey "No document on file". */
function DocumentCell({ row }: { row: PassengerRow }) {
  if (!row.document.label) return <span className="text-muted">No document on file</span>;
  return <>{row.document.expiresOn ? `${row.document.label}, expires ${formatDate(row.document.expiresOn)}` : `${row.document.label}, expiry not read yet`}</>;
}

/** A table of passengers. `columns` picks the optional columns, in the design's order. */
export function PassengerTable({ rows, label, columns }: { rows: PassengerRow[]; label: string; columns: Column[] }) {
  const has = (c: Column) => columns.includes(c);
  return (
    <TableWrap label={label}>
      <thead>
        <tr>
          <th scope="col" className={cn(th, "w-[22%]")}>Name</th>
          {has("client") ? <th scope="col" className={cn(th, "w-[17%]")}>Company</th> : null}
          {has("category") ? <th scope="col" className={cn(th, "w-[10%]")}>Category</th> : null}
          {has("phone") ? <th scope="col" className={cn(th, "w-[16%]")}>Phone</th> : null}
          {has("nationality") ? <th scope="col" className={cn(th, "w-[11%]")}>Nationality</th> : null}
          <th scope="col" className={cn(th, "w-[20%]")}>Primary document</th>
          <th scope="col" className={cn(th, "w-[13%]")}>Document status</th>
          <th scope="col" className={cn(th, "w-[13%]")}>Next flight</th>
          {has("trips") ? <th scope="col" className={cn(th, "w-[8%] text-right")}>Flights</th> : null}
          {has("profile") ? <th scope="col" className={cn(th, "w-[9%]")}>Profile</th> : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id} className="group">
            <th scope="row" className={rowTh}>
              <Link href={profileHref(r)} className={cn("no-underline hover:underline", r.closed ? "text-muted" : "text-ink hover:text-action")}>
                {r.name}
              </Link>
            </th>
            {has("client") ? (
              <td className={td}>
                {r.isCustomer ? (
                  <span className="text-[13px] font-semibold">Walk-in</span>
                ) : r.clientId ? (
                  <Link href={`/clients/${r.clientId}`}>{r.clientName}</Link>
                ) : null}
              </td>
            ) : null}
            {has("category") ? (
              <td className={td}>
                <CategoryLabel category={r.category} />
              </td>
            ) : null}
            {has("phone") ? <td className={cn(td, !r.phone && "text-muted")}>{r.phone ?? "Not given"}</td> : null}
            {has("nationality") ? <td className={cn(td, !r.nationality && "text-muted")}>{r.nationality ?? "—"}</td> : null}
            <td className={td}>
              <DocumentCell row={r} />
            </td>
            <td className={td}>
              <span className="flex flex-col items-start gap-1">
                <DocStatusChip status={r.document.status} />
                {r.entryIssues ? <span className="text-xs font-semibold text-warn">{r.entryIssues === 1 ? "1 visa or permit alert" : `${r.entryIssues} visa or permit alerts`}</span> : null}
              </span>
            </td>
            <td className={cn(td, !r.nextTrip && "text-muted")}>
              {r.nextTrip ? `${formatDate(r.nextTrip.departsAt)}, ${destination(r.nextTrip.route)}` : "None booked"}
            </td>
            {has("trips") ? <td className={cn(td, "text-right")}>{r.trips}</td> : null}
            {has("profile") ? (
              <td className={td}>
                <ProfileChip closed={r.closed} />
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </TableWrap>
  );
}

/** The last airport code of a route: "ACC → LHR → JFK" gives "JFK". */
export function destination(route: string): string {
  const parts = route.split(/→|->|-|\//).map((p) => p.trim()).filter(Boolean);
  return parts[parts.length - 1] ?? route;
}
