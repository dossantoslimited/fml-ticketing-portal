import type { Metadata } from "next";
import { Suspense } from "react";
import { Pager, SearchBox } from "@/components/accounts/account-ui";
import { FilterTabs } from "@/components/accounts/category-ui";
import { PassengerTable } from "@/components/accounts/passenger-table";
import { TableSkeleton } from "@/components/trips/trip-table";
import { ButtonLink, Card, PageHeader } from "@/components/ui/primitives";
import type { PersonnelTab } from "@/data/account-views";
import { listPassengers } from "@/data/accounts";
import { CATEGORIES, CATEGORY_GROUP } from "@/domain/personnel";

export const metadata: Metadata = { title: "Personnel" };

const TABS: PersonnelTab[] = ["all", ...CATEGORIES];

// Personnel: everyone on file, by group, with search and pages.
export default function PersonnelPage({ searchParams }: PageProps<"/passengers">) {
  return (
    <>
      <PageHeader title="Personnel" sub="Everyone on file: Expatriates, Local and Walk-ins. New personnel are added from their client’s page." actions={<ButtonLink href="/clients">Select a client</ButtonLink>} />
      <Suspense fallback={<Card><TableSkeleton rows={8} label="Loading personnel" /></Card>}>
        <PersonnelContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function PersonnelContent({ searchParams }: { searchParams: PageProps<"/passengers">["searchParams"] }) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 100) : "";
  const page = Number(typeof sp.page === "string" ? sp.page : 1) || 1;
  const tab = TABS.find((t) => t === sp.group) ?? "all";
  const result = await listPassengers(q, page, tab);

  // Keeps the search and group when moving between tabs and pages.
  const href = (next: { group?: PersonnelTab; page?: number }) => {
    const group = next.group ?? tab;
    const params = new URLSearchParams({ ...(q ? { q } : {}), ...(group !== "all" ? { group } : {}), ...(next.page ? { page: String(next.page) } : {}) });
    return `/passengers${params.size ? `?${params}` : ""}`;
  };

  return (
    <>
      {/* From the menu's search box. The number typed is not repeated here. */}
      {sp.notfound === "1" ? (
        <p role="status" className="rounded-lg bg-warn-bg px-3.5 py-2.5 text-[13px] text-warn">
          Nobody on file has that passport or Ghana Card number. Type the whole number, or search by name.
        </p>
      ) : null}
      <Card className="flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line px-4 py-3">
          <FilterTabs
            label="Personnel groups"
            tabs={TABS.map((t) => ({ label: t === "all" ? "View all" : CATEGORY_GROUP[t], count: result.counts[t], href: href({ group: t }), on: t === tab }))}
          />
          <SearchBox action="/passengers" label="Search personnel" placeholder="Name, company or nationality" q={q} hidden={tab !== "all" ? { group: tab } : undefined} />
        </div>
        {result.rows.length ? (
          <PassengerTable rows={result.rows} label="Personnel" columns={["client", "category", "nationality", "profile"]} />
        ) : (
          <p className="p-7 text-center text-muted">
            {q ? `No personnel match “${q}”. Check the spelling, or search by company.` : tab === "all" ? "No personnel on file yet. Add them from a client’s page, or add a walk-in." : `No ${CATEGORY_GROUP[tab]} on file yet.`}
          </p>
        )}
        <Pager page={result.page} pages={result.pages} total={result.total} href={(n) => href({ page: n })} />
      </Card>
    </>
  );
}
