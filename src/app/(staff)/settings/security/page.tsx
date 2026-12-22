import type { Metadata } from "next";
import { Suspense } from "react";
import { SecurityPanel } from "@/components/settings/security-panel";
import { Card, PageHeader, Skeleton } from "@/components/ui/primitives";
import { getMyProfile } from "@/data/settings";

export const metadata: Metadata = { title: "Password and verification" };

// Settings → Password and verification: change your password, or move Microsoft Authenticator to a new phone.
export default function SecuritySettingsPage() {
  return (
    <>
      <PageHeader title="Password and verification" sub="Your password and Microsoft Authenticator." />
      <Suspense fallback={<Card className="p-5"><Skeleton className="w-1/2" /></Card>}>
        <Panel />
      </Suspense>
    </>
  );
}

async function Panel() {
  const me = await getMyProfile();
  return <SecurityPanel authenticatorSince={me.authenticatorSince} />;
}
