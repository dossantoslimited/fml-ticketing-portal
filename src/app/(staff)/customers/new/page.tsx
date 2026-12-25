import type { Metadata } from "next";
import { Suspense } from "react";
import { BackLink, Breadcrumb } from "@/components/accounts/account-ui";
import { AddPassengerForm } from "@/components/accounts/add-passenger-form";
import { Card, Skeleton } from "@/components/ui/primitives";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Add a walk-in" };

// Add a private customer by typing the details from their travel document.
export default function NewCustomerPage() {
  return (
    <>
      <header className="flex flex-col gap-2">
        <BackLink href="/customers">Back to walk-ins</BackLink>
        <Breadcrumb trail={[{ label: "Walk-ins", href: "/customers" }, { label: "Add a walk-in" }]} />
        <h1 className="text-2xl font-bold">Add a walk-in</h1>
      </header>
      <Suspense fallback={<Card className="p-5"><Skeleton className="w-1/2" /></Card>}>
        <AllowedForm />
      </Suspense>
    </>
  );
}

// Only roles that may add customers see the form; others are sent to "No access".
async function AllowedForm() {
  await requireStaff("accounts");
  return <AddPassengerForm cancelHref="/customers" />;
}
