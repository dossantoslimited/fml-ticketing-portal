import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { BackLink, Breadcrumb, DocStatusChip, inputClass } from "@/components/accounts/account-ui";
import { FilterTabs } from "@/components/accounts/category-ui";
import { ComplianceReport } from "@/components/accounts/compliance-report";
import { CoordinatorCard } from "@/components/accounts/coordinator-card";
import { Empty } from "@/components/accounts/passenger-profile";
import { PassengerTable } from "@/components/accounts/passenger-table";
import { TableSkeleton } from "@/components/trips/trip-table";
import { ReadinessPill } from "@/components/readiness/readiness-pill";
import { ButtonLink, Card, CardHeader, Skeleton, TableWrap, rowTh, td, th } from "@/components/ui/primitives";
import type { ClientDetail, PassengerRow } from "@/data/account-views";
import { getClient } from "@/data/accounts";
import { cn, formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Client" };

// The tabs, in order.
const TABS = ["passengers", "trips", "alerts", "compliance"] as const;

// Groups on the personnel list. A client has no walk-ins.
const GROUPS = { all: "View all", expatriate: "Expatriates", local: "Local" } as const;
type Group = keyof typeof GROUPS;

// Filters on the passenger register, read from the address.
const STATUS_FILTER = { active: "Active", closed: "Closed", all: "All" } as const;
const DOC_FILTER = { any: "Any status", expired: "Expired", expiring_soon: "Expiring soon", valid: "Valid", missing: "Missing" } as const;

// A value from the address bar, if it is one of the allowed keys.
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

// Client profile: coordinator, summary tiles and the passengers, trips and document alerts tabs.
export default function ClientPage({ params, searchParams }: PageProps<"/clients/[id]">) {
  return (
    <Suspense fallback={<ClientSkeleton />}>
      <ClientContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function ClientContent({ params, searchParams }: Pick<PageProps<"/clients/[id]">, "params" | "searchParams">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const client = await getClient(id);
  if (!client) notFound();

  const tab = pick(sp.tab, TABS, "passengers");
  const base = `/clients/${client.id}`;

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <BackLink href="/clients">Back to clients</BackLink>
          <Breadcrumb trail={[{ label: "Clients", href: "/clients" }, { label: client.name }]} />
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-bold">{client.name}</h1>
            <span className="text-[13px] text-muted">Client since {new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "Africa/Accra" }).format(new Date(client.createdAt))}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/intake">Upload document</ButtonLink>
          <ButtonLink href={`${base}/passengers/new`} variant="primary">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add new personnel
          </ButtonLink>
        </div>
      </header>

      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))]">
        <CoordinatorCard clientId={client.id} coordinator={client.coordinator} />
        <Card className="grid grid-cols-2 gap-3.5 p-4.5">
          <Tile href={`${base}?tab=passengers`} label="Active personnel" value={client.stats.active} />
          <Tile href={`${base}?tab=trips`} label="Travelling within 14 days" value={client.stats.travellingSoon} />
          <Tile href={`${base}?tab=alerts`} label="Document issues" value={client.stats.documentIssues} bad />
          <Tile href={`${base}?tab=passengers&status=closed`} label="Closed profiles" value={client.stats.closed} />
        </Card>
      </div>

      {/* Tabs are links, so each one has its own address and works without JavaScript. */}
      <nav aria-label="Sections" className="flex flex-wrap gap-1 border-b border-line">
        <TabLink href={`${base}?tab=passengers`} on={tab === "passengers"}>Personnel ({client.stats.active})</TabLink>
        <TabLink href={`${base}?tab=trips`} on={tab === "trips"}>Upcoming flights ({client.upcoming.length})</TabLink>
        <TabLink href={`${base}?tab=alerts`} on={tab === "alerts"}>Document alerts ({client.alerts.length})</TabLink>
        <TabLink href={`${base}?tab=compliance`} on={tab === "compliance"}>Compliance report</TabLink>
      </nav>

      {tab === "passengers" ? <PassengerRegister client={client} sp={sp} /> : null}
      {tab === "trips" ? <UpcomingTrips client={client} /> : null}
      {tab === "alerts" ? <DocumentAlerts client={client} /> : null}
      {tab === "compliance" ? <ComplianceReport clientName={client.name} rows={client.compliance} /> : null}
    </>
  );
}

// One summary tile, linking to the matching tab.
function Tile({ href, label, value, bad }: { href: string; label: string; value: number; bad?: boolean }) {
  return (
    <Link href={href} className={cn("flex flex-col gap-1 rounded-[10px] p-3 text-inherit no-underline", bad && value ? "bg-bad-bg" : "bg-page")}>
      <span className={cn("text-xs", bad && value ? "text-bad-ink" : "text-muted")}>{label}</span>
      <span className={cn("text-[26px] font-bold", bad && value ? "text-bad" : "text-ink")}>{value}</span>
    </Link>
  );
}

// One tab. The current one is underlined in blue.
function TabLink({ href, on, children }: { href: string; on: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={cn("-mb-px border-b-2 px-3.5 py-2.5 text-sm font-semibold no-underline", on ? "border-action text-ink" : "border-transparent text-muted hover:text-ink")}
    >
      {children}
    </Link>
  );
}

// The client's personnel, with search, profile status and document status filters.
function PassengerRegister({ client, sp }: { client: ClientDetail; sp: Record<string, string | string[] | undefined> }) {
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const status = pick(sp.status, Object.keys(STATUS_FILTER) as (keyof typeof STATUS_FILTER)[], "active");
  const docs = pick(sp.docs, Object.keys(DOC_FILTER) as (keyof typeof DOC_FILTER)[], "any");

  const group = pick(sp.group, Object.keys(GROUPS) as Group[], "all");

  const keep = (r: PassengerRow) =>
    (status === "all" || (status === "closed") === r.closed) &&
    (docs === "any" || r.document.status === docs) &&
    (!q || r.name.toLowerCase().includes(q.toLowerCase()));
  const found = client.passengers.filter(keep);
  const rows = found.filter((r) => group === "all" || r.category === group);
  const groupHref = (g: Group) => `/clients/${client.id}?${new URLSearchParams({ tab: "passengers", status, docs, ...(q ? { q } : {}), ...(g !== "all" ? { group: g } : {}) })}`;

  return (
    <Card className="flex flex-col">
      {/* Filters: a plain form that reloads the page with the chosen values. */}
      <form action={`/clients/${client.id}`} className="flex flex-wrap items-center gap-2.5 px-4 py-3.5">
        <input type="hidden" name="tab" value="passengers" />
        {group !== "all" ? <input type="hidden" name="group" value={group} /> : null}
        <h2 className="mr-auto text-base font-semibold">Personnel management</h2>
        <label className="flex min-h-[38px] items-center gap-2 rounded-lg border border-field bg-white px-2.5">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5A6577" strokeWidth={2}>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input type="search" name="q" defaultValue={q} aria-label="Search personnel" placeholder="Search personnel" className="w-[180px] border-0 bg-transparent text-sm outline-none" />
        </label>
        <Select label="Status" name="status" value={status} options={STATUS_FILTER} />
        <Select label="Documents" name="docs" value={docs} options={DOC_FILTER} />
        <button type="submit" className="inline-flex min-h-[38px] cursor-pointer items-center rounded-lg border border-field bg-white px-3 text-[13px] font-semibold hover:border-action hover:text-action">
          Apply
        </button>
      </form>
      <div className="border-b border-line px-4 pb-3">
        <FilterTabs
          label="Personnel groups"
          tabs={(Object.keys(GROUPS) as Group[]).map((g) => ({ label: GROUPS[g], count: g === "all" ? found.length : found.filter((r) => r.category === g).length, href: groupHref(g), on: g === group }))}
        />
      </div>
      {rows.length ? (
        <PassengerTable rows={rows} label="Personnel" columns={["category", "nationality", "profile"]} />
      ) : (
        <Empty>{client.passengers.length ? "No personnel match these filters." : "No personnel yet. Use Add new personnel to register the first person."}</Empty>
      )}
      <div className="flex flex-wrap justify-between gap-2 border-t border-line-soft px-4 py-3 text-[13px] text-muted">
        <span>
          Showing {rows.length} of {client.passengers.length} personnel
        </span>
        <Link href={`/passengers?q=${encodeURIComponent(client.name)}`} className="font-semibold">
          Open in Personnel
        </Link>
      </div>
    </Card>
  );
}

// A small labelled dropdown for the filters.
function Select({ label, name, value, options }: { label: string; name: string; value: string; options: Record<string, string> }) {
  return (
    <label className="flex items-center gap-1.5 text-[13px] text-muted">
      {label}
      <select name={name} defaultValue={value} className={cn(inputClass, "min-h-[38px] w-auto")}>
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

// Booked trips from today, with each passenger's readiness.
function UpcomingTrips({ client }: { client: ClientDetail }) {
  return (
    <Card className="flex flex-col">
      <CardHeader title="Upcoming flights">
        <Link href="/trips?view=upcoming" className="font-semibold">
          All travel
        </Link>
      </CardHeader>
      {client.upcoming.length ? (
        <TableWrap label="Upcoming flights">
          <thead>
            <tr>
              <th scope="col" className={cn(th, "w-[34%]")}>Name</th>
              <th scope="col" className={cn(th, "w-[22%]")}>Route</th>
              <th scope="col" className={cn(th, "w-[18%]")}>Departs</th>
              <th scope="col" className={cn(th, "w-[26%]")}>Readiness</th>
            </tr>
          </thead>
          <tbody>
            {client.upcoming.map((t) => (
              <tr key={t.id} className="group">
                <th scope="row" className={rowTh}>
                  <Link href={`/passengers/${t.passengerId}`} className="text-ink no-underline hover:text-action hover:underline">
                    {t.passengerName}
                  </Link>
                </th>
                <td className={td}>{t.route}</td>
                <td className={td}>{formatDate(t.departsAt)}</td>
                <td className={td}>{t.readiness ? <ReadinessPill passengerName={t.passengerName} route={t.route} departsAt={t.departsAt} readiness={t.readiness} /> : null}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <Empty>No upcoming flights for this client.</Empty>
      )}
    </Card>
  );
}

// Expired, missing and soon-expiring documents among the client's active personnel.
function DocumentAlerts({ client }: { client: ClientDetail }) {
  return (
    <Card className="flex flex-col">
      <CardHeader title="Document alerts" />
      {client.alerts.length ? (
        <TableWrap label="Document alerts">
          <thead>
            <tr>
              <th scope="col" className={cn(th, "w-[34%]")}>Name</th>
              <th scope="col" className={cn(th, "w-[22%]")}>Document</th>
              <th scope="col" className={cn(th, "w-[20%]")}>Expires</th>
              <th scope="col" className={cn(th, "w-[24%]")}>Status</th>
            </tr>
          </thead>
          <tbody>
            {client.alerts.map((a) => (
              <tr key={a.id} className="group">
                <th scope="row" className={rowTh}>
                  <Link href={`/passengers/${a.passengerId}`} className="text-ink no-underline hover:text-action hover:underline">
                    {a.passengerName}
                  </Link>
                </th>
                <td className={td}>{a.documentType}</td>
                <td className={cn(td, !a.expiresOn && "text-muted")}>{a.expiresOn ? formatDate(a.expiresOn) : "Not on file"}</td>
                <td className={td}>
                  <DocStatusChip status={a.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <Empty>No document problems for this client.</Empty>
      )}
    </Card>
  );
}

// Placeholder while the client loads.
function ClientSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="w-32" />
        <Skeleton className="h-7 w-72" />
      </div>
      <Card>
        <TableSkeleton rows={6} label="Loading client" />
      </Card>
    </>
  );
}
