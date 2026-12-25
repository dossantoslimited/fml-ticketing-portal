import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PassengerProfile } from "@/components/accounts/passenger-profile";
import { ProfileSkeleton } from "@/components/accounts/profile-skeleton";
import { getPassenger } from "@/data/accounts";

export const metadata: Metadata = { title: "Personnel" };

// A client passenger's profile. Customers have their own address under /customers.
export default function PassengerPage({ params }: PageProps<"/passengers/[id]">) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <Passenger params={params} />
    </Suspense>
  );
}

async function Passenger({ params }: Pick<PageProps<"/passengers/[id]">, "params">) {
  const { id } = await params;
  const p = await getPassenger(id);
  if (!p) notFound();
  if (p.isCustomer) redirect(`/customers/${p.id}`);
  return <PassengerProfile p={p} />;
}
