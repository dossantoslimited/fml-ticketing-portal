import type { Metadata } from "next";
import { Suspense } from "react";
import { DocumentRulesForm } from "@/components/settings/rules-forms";
import { Card, PageHeader, Skeleton } from "@/components/ui/primitives";
import { getAgencyRules } from "@/data/rules";
import { requireStaff } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Document rules" };

// Settings → Document rules. Staff Admin only.
export default function RulesPage() {
  return (
    <>
      <PageHeader title="Document rules" sub="When a travel document passes, and when staff are warned before it expires." />
      <Suspense fallback={<Card className="p-5"><Skeleton className="w-1/2" /></Card>}>
        <Rules />
      </Suspense>
    </>
  );
}

async function Rules() {
  await requireStaff("agency_settings");
  const { rules, updatedAt } = await getAgencyRules();
  return (
    <>
      {updatedAt ? <p className="text-xs text-muted">Last changed {formatDateTime(updatedAt)}.</p> : null}
      <DocumentRulesForm rules={rules} />
    </>
  );
}
