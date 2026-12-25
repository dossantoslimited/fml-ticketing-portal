import { getAgencyRules } from "@/data/rules";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink, Breadcrumb } from "@/components/accounts/account-ui";
import { CancelTrip } from "@/components/trips/cancel-trip";
import { NewTripForm } from "@/components/trips/new-trip-form";
import { Card, Chip, Skeleton } from "@/components/ui/primitives";
import { isId } from "@/data/accounts";
import { getTrip } from "@/data/trips";
import { CANCEL_REASON_LABEL, type CancelReason } from "@/domain/trips";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Change trip" };

// Change a booked trip's flights or ticket name, or cancel it. ?from=profile returns to the passenger.
export default function TripPage({ params, searchParams }: PageProps<"/trips/[id]">) {
  return (
    <Suspense fallback={<Card className="flex flex-col gap-3 p-5" aria-busy="true"><Skeleton className="w-1/3" /><Skeleton className="w-2/3" /></Card>}>
      <Trip params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Trip({ params, searchParams }: Pick<PageProps<"/trips/[id]">, "params" | "searchParams">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!isId(id)) notFound();
  const trip = await getTrip(id);
  const { rules } = await getAgencyRules();
  if (!trip) notFound();

  const fromProfile = sp.from === "profile";
  const back = fromProfile ? `/passengers/${trip.person.id}` : "/trips?view=upcoming";
  const returnTo = fromProfile ? "profile" : "trips";

  return (
    <>
      <header className="flex flex-col gap-2">
        <BackLink href={back}>{fromProfile ? `Back to ${trip.person.name}` : "Back to trips"}</BackLink>
        <Breadcrumb trail={[{ label: "Travel", href: "/trips" }, { label: `${trip.person.name}, ${trip.route}` }]} />
        <h1 className="text-2xl font-bold">{trip.status === "booked" ? "Change trip" : "Trip"}</h1>
        <span className="text-[13px] text-muted">
          {trip.route}, departs {formatDateTime(trip.departsAt)}
        </span>
      </header>

      {trip.status === "booked" ? (
        <>
          <NewTripForm choices={{ clients: [], customers: [], passportMinMonths: rules.passportMinMonths }} existing={trip} returnTo={returnTo} cancelHref={back} />
          <CancelTrip tripId={trip.id} route={trip.route} returnTo={returnTo} />
        </>
      ) : (
        <Card className="flex flex-col gap-2 p-5">
          <Chip tone={trip.status === "cancelled" ? "bad" : "na"} className="self-start">
            {trip.status === "cancelled" ? "Cancelled" : "Completed"}
          </Chip>
          <p className="text-sm">
            {trip.status === "cancelled"
              ? `This trip was cancelled${trip.cancelReason && trip.cancelReason in CANCEL_REASON_LABEL ? `: ${CANCEL_REASON_LABEL[trip.cancelReason as CancelReason].toLowerCase()}` : ""}. It can no longer be changed. To travel, add a new trip.`
              : "This trip has taken place and can no longer be changed."}
          </p>
        </Card>
      )}
    </>
  );
}
