import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PassengerProfile } from "@/components/accounts/passenger-profile";
import { ProfileSkeleton } from "@/components/accounts/profile-skeleton";
import { getPassenger } from "@/data/accounts";

export const metadata: Metadata = { title: "Customer" };

// A private customer's profile. Same layout as a passenger, without a client.
export default function CustomerPage({ params }: PageProps<"/customers/[id]">) {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <Customer params={params} />
    </Suspense>
  );
}

async function Customer({ params }: Pick<PageProps<"/customers/[id]">, "params">) {
  const { id } = await params;
  const p = await getPassenger(id);
  if (!p) notFound();
  if (!p.isCustomer) redirect(`/passengers/${p.id}`);
  return <PassengerProfile p={p} />;
}
