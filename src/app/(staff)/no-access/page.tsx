import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/primitives";
import { ROLE_LABEL } from "@/domain/auth-policy";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "No access" };

// Shown when someone opens a page their role does not include (IT always lands here for now).
export default function NoAccessPage() {
  return (
    <Suspense fallback={<PageHeader title="No access to this page" />}>
      <NoAccess />
    </Suspense>
  );
}

// Names the person's role so they know why.
async function NoAccess() {
  const staff = await requireStaff();
  return (
    <>
      <PageHeader title="No access to this page" />
      <p className="max-w-xl text-muted">
        Your role ({ROLE_LABEL[staff.role]}) does not include this page. Use the menu to open the pages you can use, or ask a Staff Admin if you
        need more access.
      </p>
    </>
  );
}
