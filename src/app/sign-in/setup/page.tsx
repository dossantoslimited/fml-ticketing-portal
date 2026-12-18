import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Heading } from "@/components/auth/auth-ui";
import { SetupFlow } from "@/components/auth/setup-flow";
import { getSignInState, nextSignInStep } from "@/lib/auth/session";

// First sign-in (or after a lost phone): set up Microsoft Authenticator.
export default function SetupPage() {
  return (
    <Suspense fallback={<Heading title="Set up verification" />}>
      <Setup />
    </Suspense>
  );
}

async function Setup() {
  // Only allowed when set-up really is the next step.
  const state = await getSignInState();
  if (!state) redirect("/sign-in");
  const step = nextSignInStep(state);
  if (step !== "/sign-in/setup") redirect(step ?? "/");

  return <SetupFlow />;
}
