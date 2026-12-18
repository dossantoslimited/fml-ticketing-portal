import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Heading } from "@/components/auth/auth-ui";
import { BackupCodeForm } from "@/components/auth/backup-code-form";
import { getSignInState } from "@/lib/auth/session";

// Lost phone: sign in with a backup code instead of the authenticator.
export default function BackupPage() {
  return (
    <Suspense fallback={<Heading title="Enter a backup code" />}>
      <Backup />
    </Suspense>
  );
}

async function Backup() {
  // Only for someone who passed the password step, has an authenticator, and has not entered a code yet.
  const state = await getSignInState();
  if (!state?.profile?.active) redirect("/sign-in");
  if (state.verified) redirect("/");
  if (!state.hasAuthenticator) redirect("/sign-in/setup");

  return (
    <>
      <Heading title="Enter a backup code">Use one of the 8 backup codes you saved when you set up verification. Each code works once.</Heading>
      <BackupCodeForm />
    </>
  );
}
