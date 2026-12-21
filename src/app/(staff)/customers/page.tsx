import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Pager, SearchBox } from "@/components/accounts/account-ui";
import { PassengerTable } from "@/components/accounts/passenger-table";
import { TableSkeleton } from "@/components/trips/trip-table";
import { Card, PageHeader } from "@/components/ui/primitives";
import { listCustomers } from "@/data/accounts";
import { cn } from "@/lib/format";

export const metadata: Metadata = { title: "Customers" };

// Customers: private customers who book for themselves, and the two ways to add one.
export default function CustomersPage({ searchParams }: PageProps<"/customers">) {
  return (
    <>
      <PageHeader title="Customers" />
      <Card aria-labelledby="new-customer" className="flex flex-col gap-3.5 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="new-customer" className="text-lg font-semibold">New customer</h2>
          <p className="text-[13px] text-muted">Upload the customer’s passport or Ghana Card to create their record, or enter the details manually.</p>
        </div>
        <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]">
          {/* Upload arrives with the Documents screens. */}
          <BigOption title="Upload document" sub="Arrives with the Documents screens" icon="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
          <BigOption href="/customers/new" title="Enter details manually" sub="When the customer has no document with them" icon="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
        </div>
      </Card>
      <Suspense fallback={<Card><TableSkeleton rows={6} label="Loading customers" /></Card>}>
        <CustomersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// A large option card. Without a link it shows as unavailable.
function BigOption({ href, title, sub, icon }: { href?: string; title: string; sub: string; icon: string }) {
  const body: ReactNode = (
    <>
      <span className="flex size-11 flex-none items-center justify-center rounded-[10px] bg-info-bg text-action">
        <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
          <path d={icon} />
        </svg>
      </span>
      <span className="flex flex-col gap-0.5">
        <strong className="text-ink">{title}</strong>
        <span className="text-[13px] text-muted">{sub}</span>
      </span>
    </>
  );
  const box = "flex items-center gap-3.5 rounded-[10px] border border-line p-4 no-underline";
  return href ? (
    <Link href={href} className={cn(box, "hover:border-action")}>{body}</Link>
  ) : (
    <div aria-disabled="true" className={cn(box, "cursor-not-allowed opacity-55")}>{body}</div>
  );
}

async function CustomersContent({ searchParams }: { searchParams: PageProps<"/customers">["searchParams"] }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const result = await listCustomers(q, page);
  const href = (n: number) => `/customers?${new URLSearchParams({ ...(q ? { q } : {}), page: String(n) })}`;

  return (
    <Card className="flex flex-col">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-line px-4 py-3">
        <SearchBox action="/customers" label="Search customers" placeholder="Name or phone" q={q} />
      </div>
      {result.rows.length ? (
        <PassengerTable rows={result.rows} label="Customers" columns={["phone", "trips"]} />
      ) : (
        <p className="p-7 text-center text-muted">{q ? `No customers match “${q}”.` : "No customers yet. Use Enter details manually to add the first one."}</p>
      )}
      <Pager page={result.page} pages={result.pages} total={result.total} href={href} />
    </Card>
  );
}
