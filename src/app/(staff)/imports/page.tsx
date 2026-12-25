import type { Metadata } from "next";
import { Suspense } from "react";
import { BatchUpload } from "@/components/trips/batch-upload";
import { Card, PageHeader, Skeleton } from "@/components/ui/primitives";
import { tripChoices } from "@/data/trips";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Batch upload tickets" };

// Batch upload tickets: read several booking-system PDFs and save their trips after checking them.
export default function ImportsPage() {
  return (
    <>
      <PageHeader title="Batch upload tickets" sub="Turn itinerary PDFs from the booking system into flights, several at once." />
      <Suspense fallback={<Card className="p-5"><Skeleton className="w-1/2" /></Card>}>
        <Import />
      </Suspense>
    </>
  );
}

async function Import() {
  await requireStaff("imports");
  return <BatchUpload choices={await tripChoices()} />;
}
