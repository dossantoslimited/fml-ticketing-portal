import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Heading } from "@/components/auth/auth-ui";
import { VerifyForm } from "@/components/auth/verify-form";
import { homeFor } from "@/domain/auth-policy";
import { getSignInState, nextSignInStep } from "@/lib/auth/session";

// Step 2 of sign-in: the code from Microsoft Authenticator.
export default function VerifyPage({ searchParams }: PageProps<"/sign-in/verify">) {
  return (
    <Suspense fallback={<Heading title="Enter verification code" />}>
      <Verify searchParams={searchParams} />
    </Suspense>
  );
}

async function Verify({ searchParams }: { searchParams: PageProps<"/sign-in/verify">["searchParams"] }) {
  // Only show this screen when the code really is the next step.
  const state = await getSignInState();
  if (!state) redirect("/sign-in");
  const step = nextSignInStep(state);
  if (step !== "/sign-in/verify") redirect(step ?? homeFor(state.profile!.role));

  // Keep the page they were trying to open, to go there afterwards.
  const next = (await searchParams).next;

  return (
    <>
      <Heading title="Enter verification code">
        Open Microsoft Authenticator and enter the 6-digit code shown for Fourche Maline. Codes change every 30 seconds.
      </Heading>
      <VerifyForm next={typeof next === "string" ? next : undefined} />
    </>
  );
}
