import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NewTripForm } from "@/components/trips/new-trip-form";
import { TableSkeleton, TripsTable } from "@/components/trips/trip-table";
import { ButtonLink, Card, PageHeader, Skeleton } from "@/components/ui/primitives";
import { isId } from "@/data/accounts";
import { tripChoices } from "@/data/trips";
import { isTripView, listTrips } from "@/data/repository";
import { TRIP_VIEWS, type TripView } from "@/data/views";
import { cn } from "@/lib/format";

export const metadata: Metadata = { title: "Trips" };

// Message shown when a filter has no trips.
const EMPTY: Record<TripView, string> = {
  d3: "Nobody is travelling in the next 3 days.",
  d14: "Nobody is travelling in the next 14 days.",
  upcoming: "No upcoming trips are booked.",
  past: "No completed trips yet.",
  cancelled: "No cancelled trips.",
};

// Trips: filter buttons and the matching trips. The filter comes from ?view= in the address.
// ?new=1 opens the New trip form; &passenger=<id> starts it with that person chosen.
export default function TripsPage({ searchParams }: PageProps<"/trips">) {
  return (
    <>
      <PageHeader
        title="Trips"
        actions={
          <ButtonLink href="/trips?new=1" variant="primary">
            New trip
          </ButtonLink>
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
  const raw = (await searchParams).view;
  // Unknown or missing values fall back to the default view rather than erroring.
  const view: TripView = isTripView(raw) ? raw : "d14";
  const { rows, counts } = await listTrips(view);

  return (
    <>
      {/* Filter buttons, each with its count. */}
      <nav aria-label="Trip filters" className="flex flex-wrap gap-1.5">
        {TRIP_VIEWS.map((v) => {
          const on = v.id === view;
          return (
            <Link
              key={v.id}
              href={`/trips?view=${v.id}`}
              aria-current={on ? "page" : undefined}
              className={cn(
                "inline-flex min-h-[38px] items-center rounded-full border px-3.5 text-[13px] font-semibold no-underline",
                on ? "border-ink bg-ink text-white" : "border-field bg-white text-body hover:border-action hover:text-action",
              )}
            >
              {v.label} ({counts[v.id]})
            </Link>
          );
        })}
      </nav>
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
