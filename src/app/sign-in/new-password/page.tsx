import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Heading } from "@/components/auth/auth-ui";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { getSignInState } from "@/lib/auth/session";

// New password: first sign-in with a temporary password, or after opening a reset link.
export default function NewPasswordPage() {
  return (
    <Suspense fallback={<Heading title="Set a new password" />}>
      <NewPassword />
    </Suspense>
  );
}

async function NewPassword() {
  // A reset link signs the person in first (see /auth/confirm). Without that, the link was bad.
  const state = await getSignInState();
  if (!state?.profile?.active) redirect("/sign-in/forgot?expired=1");
  const isFirstSignIn = state.profile.must_change_password;

  return (
    <>
      {/* Wording differs between first sign-in and a reset. */}
      <Heading title={isFirstSignIn ? "Create your password" : "Set a new password"}>
        {isFirstSignIn ? (
          <>
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">First sign-in</p>
            You signed in with a temporary password from your Staff Admin. Choose your own password to continue.
          </>
        ) : (
          "You opened the reset link sent to your email. Choose a new password. You will then enter a code from Microsoft Authenticator."
        )}
      </Heading>
      <NewPasswordForm fullName={state.profile.full_name} firstSignIn={isFirstSignIn} />
    </>
  );
}
