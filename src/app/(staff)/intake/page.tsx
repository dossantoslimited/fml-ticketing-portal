import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink, Breadcrumb } from "@/components/accounts/account-ui";
import { IntakeFlow } from "@/components/documents/intake-flow";
import type { ChosenPerson } from "@/components/documents/person-step";
import { Card, Skeleton } from "@/components/ui/primitives";
import { isId } from "@/data/accounts";
import { intakeChoices } from "@/data/documents";

export const metadata: Metadata = { title: "Upload document" };

// Document intake: upload a passport or Ghana Card, read it, check it and save it.
// ?passenger=<id> starts with that person chosen; ?customer=new starts with a new customer.
export default function IntakePage({ searchParams }: PageProps<"/intake">) {
  return (
    <>
      <header className="flex flex-col gap-2">
        <BackLink href="/documents">Back to documents</BackLink>
        <Breadcrumb trail={[{ label: "Documents", href: "/documents" }, { label: "Upload document" }]} />
        <h1 className="text-2xl font-bold">Upload document</h1>
      </header>
      <Suspense fallback={<Card className="flex flex-col gap-3 p-5" aria-busy="true"><Skeleton className="w-1/3" /><Skeleton className="w-2/3" /></Card>}>
        <Intake searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Intake({ searchParams }: { searchParams: PageProps<"/intake">["searchParams"] }) {
  const [sp, choices] = await Promise.all([searchParams, intakeChoices()]);

  // Start with a person already chosen when the page was opened from a profile.
  let initial: ChosenPerson | null = null;
  let cancelHref = "/documents";
  if (isId(sp.passenger)) {
    const client = choices.clients.find((c) => c.passengers.some((p) => p.id === sp.passenger));
    const person = client?.passengers.find((p) => p.id === sp.passenger) ?? choices.customers.find((p) => p.id === sp.passenger);
    if (person) {
      initial = client
        ? { kind: "client", clientId: client.id, clientName: client.name, passengerId: person.id, name: person.name, person }
        : { kind: "customer", passengerId: person.id, name: person.name, person };
      cancelHref = `/${client ? "passengers" : "customers"}/${person.id}`;
    }
  } else if (sp.customer === "new") {
    initial = { kind: "customer", passengerId: "new-customer", name: "New customer, from the document" };
    cancelHref = "/customers";
  }

  return <IntakeFlow choices={choices} initial={initial} cancelHref={cancelHref} />;
}
