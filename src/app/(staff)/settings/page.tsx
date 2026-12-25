import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileForm } from "@/components/settings/profile-form";
import { Card, PageHeader, Skeleton } from "@/components/ui/primitives";
import { getMyProfile } from "@/data/settings";

export const metadata: Metadata = { title: "Settings" };

// Settings → General: your own profile.
export default function GeneralSettingsPage() {
  return (
    <>
      <PageHeader title="My account" sub="Your profile." />
      <Suspense fallback={<Card className="p-5"><Skeleton className="w-1/2" /></Card>}>
        <Profile />
      </Suspense>
    </>
  );
}

async function Profile() {
  const me = await getMyProfile();
  return <ProfileForm fullName={me.fullName} email={me.email} phone={me.phone} role={me.role} />;
}
