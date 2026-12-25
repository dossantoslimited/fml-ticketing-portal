import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink, Breadcrumb } from "@/components/accounts/account-ui";
import { AddPassengerForm } from "@/components/accounts/add-passenger-form";
import { Card, Skeleton } from "@/components/ui/primitives";
import { getClient } from "@/data/accounts";

export const metadata: Metadata = { title: "Add new personnel" };

// Add a passenger under a client, by typing the details from their travel document.
export default function NewPassengerPage({ params }: PageProps<"/clients/[id]/passengers/new">) {
  return (
    <Suspense fallback={<Card className="p-5"><Skeleton className="w-1/2" /></Card>}>
      <NewPassenger params={params} />
    </Suspense>
  );
}

async function NewPassenger({ params }: Pick<PageProps<"/clients/[id]/passengers/new">, "params">) {
  const { id } = await params;
  const client = await getClient(id);
  if (!client) notFound();

  return (
    <>
      <header className="flex flex-col gap-2">
        <BackLink href={`/clients/${client.id}`}>Back to {client.name}</BackLink>
        <Breadcrumb trail={[{ label: "Clients", href: "/clients" }, { label: client.name, href: `/clients/${client.id}` }, { label: "Add new personnel" }]} />
        <h1 className="text-2xl font-bold">Add new personnel</h1>
      </header>
      <AddPassengerForm client={{ id: client.id, name: client.name }} cancelHref={`/clients/${client.id}`} />
    </>
  );
}
