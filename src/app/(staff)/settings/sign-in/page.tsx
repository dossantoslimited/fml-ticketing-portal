import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInRulesForm } from "@/components/settings/rules-forms";
import { Card, PageHeader, Skeleton } from "@/components/ui/primitives";
import { getAgencyRules } from "@/data/rules";
import { requireStaff } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Sign-in security" };

// Settings → Sign-in security. Staff Admin only.
export default function RulesPage() {
  return (
    <>
      <PageHeader title="Sign-in security" sub="Applies to every staff account, including Staff Admins." />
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
      <SignInRulesForm rules={rules} />
    </>
  );
}
