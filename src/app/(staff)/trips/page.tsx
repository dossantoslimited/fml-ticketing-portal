import type { Metadata } from "next";
import { Suspense } from "react";
import { FilterTabs } from "@/components/accounts/category-ui";
import { NewTripForm } from "@/components/trips/new-trip-form";
import { TableSkeleton, TripsTable } from "@/components/trips/trip-table";
import { ButtonLink, Card, PageHeader, Skeleton } from "@/components/ui/primitives";
import { isId } from "@/data/accounts";
import { tripChoices } from "@/data/trips";
import { isTripScope, isTripView, listTrips } from "@/data/repository";
import { TRIP_SCOPES, TRIP_VIEWS, type TripScope, type TripView } from "@/data/views";

export const metadata: Metadata = { title: "Travel" };

// Message shown when a filter has no trips.
const EMPTY: Record<TripView, string> = {
  d3: "Nobody is travelling in the next 3 days.",
  d14: "Nobody is travelling in the next 14 days.",
  upcoming: "No upcoming flights are booked.",
  past: "No past flights yet.",
  cancelled: "No cancelled flights.",
};

// Trips: filter buttons and the matching trips. The filter comes from ?view= in the address.
// ?new=1 opens the New trip form; &passenger=<id> starts it with that person chosen.
export default function TripsPage({ searchParams }: PageProps<"/trips">) {
  return (
    <>
      <PageHeader
        title="Travel management"
        sub="View, change or cancel flight schedules."
        actions={
          <>
            <ButtonLink href="/imports">Batch upload tickets</ButtonLink>
            <ButtonLink href="/trips?new=1" variant="primary">
              Manual entry
            </ButtonLink>
          </>
        }
      />
      <Suspense fallback={null}>
        <NewTrip searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<TripsSkeleton />}>
        <TripsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// Loads the trips for the chosen filter.
async function TripsContent({ searchParams }: { searchParams: PageProps<"/trips">["searchParams"] }) {
  const { view: raw, type } = await searchParams;
  // Unknown or missing values fall back to the default view rather than erroring.
  const view: TripView = isTripView(raw) ? raw : "d14";
  const scope: TripScope = isTripScope(type) ? type : "all";
  const { rows, counts, scopeCounts } = await listTrips(view, scope);
  const href = (v: TripView, s: TripScope) => `/trips?view=${v}${s === "all" ? "" : `&type=${s}`}`;

  return (
    <>
      {/* International or local, then when. */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <FilterTabs label="International or local" tabs={TRIP_SCOPES.map((t) => ({ label: t.label, count: scopeCounts[t.id], href: href(view, t.id), on: t.id === scope }))} />
        <FilterTabs label="Travel dates" tabs={TRIP_VIEWS.map((v) => ({ label: v.label, count: counts[v.id], href: href(v.id, scope), on: v.id === view }))} />
      </div>
      {/* The trips, or a message when there are none. */}
      <Card className="flex flex-col">
        {rows.length ? <TripsTable rows={rows} /> : <p className="p-6 text-center text-muted">{EMPTY[view]}</p>}
      </Card>
    </>
  );
}

// The New trip form, when the address asks for it.
async function NewTrip({ searchParams }: { searchParams: PageProps<"/trips">["searchParams"] }) {
  const sp = await searchParams;
  if (sp.new !== "1") return null;
  const passenger = isId(sp.passenger) ? sp.passenger : undefined;
  const fromProfile = passenger !== undefined && sp.from === "profile";
  return (
    <Suspense fallback={<Card className="p-5"><Skeleton className="w-1/3" /></Card>}>
      <NewTripLoaded passenger={passenger} fromProfile={fromProfile} />
    </Suspense>
  );
}

async function NewTripLoaded({ passenger, fromProfile }: { passenger?: string; fromProfile: boolean }) {
  const choices = await tripChoices();
  return (
    <NewTripForm
      choices={choices}
      initialPassengerId={passenger}
      returnTo={fromProfile ? "profile" : "trips"}
      cancelHref={fromProfile && passenger ? `/passengers/${passenger}` : "/trips"}
    />
  );
}

// Grey placeholder rows while trips load.
function TripsSkeleton() {
  return (
    <Card>
      <TableSkeleton rows={6} label="Loading trips" />
    </Card>
  );
}
