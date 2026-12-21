import type { Metadata } from "next";
import { Suspense } from "react";
import { Pager, SearchBox } from "@/components/accounts/account-ui";
import { PassengerTable } from "@/components/accounts/passenger-table";
import { TableSkeleton } from "@/components/trips/trip-table";
import { ButtonLink, Card, PageHeader } from "@/components/ui/primitives";
import { listPassengers } from "@/data/accounts";

export const metadata: Metadata = { title: "Passengers" };

// Header, the same while loading and once loaded.
const header = (
  <PageHeader
    title="Passengers"
    sub="New passengers are added from the client profile."
    actions={<ButtonLink href="/customers">View customers</ButtonLink>}
  />
);

// Passengers: everyone on file, client passengers and customers, with search and pages.
export default function PassengersPage({ searchParams }: PageProps<"/passengers">) {
  return (
    <>
      {header}
      <Suspense fallback={<Card><TableSkeleton rows={8} label="Loading passengers" /></Card>}>
        <PassengersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PassengersContent({ searchParams }: { searchParams: PageProps<"/passengers">["searchParams"] }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const result = await listPassengers(q, page);

  // Keeps the search when moving between pages.
  const href = (n: number) => `/passengers?${new URLSearchParams({ ...(q ? { q } : {}), page: String(n) })}`;

  return (
    <Card className="flex flex-col">
      <div className="flex flex-wrap items-center gap-2.5 border-b border-line px-4 py-3">
        <SearchBox action="/passengers" label="Search passengers" placeholder="Name, client or document" q={q} />
      </div>
      {result.rows.length ? (
        <PassengerTable rows={result.rows} label="Passengers" columns={["client", "nationality", "profile"]} />
      ) : (
        <p className="p-7 text-center text-muted">
          {q ? `No passengers match “${q}”. Check the spelling, or search by client.` : "No passengers on file yet. Add them from a client’s profile, or add a customer."}
        </p>
      )}
      <Pager page={result.page} pages={result.pages} total={result.total} href={href} />
    </Card>
  );
}
