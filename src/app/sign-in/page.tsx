import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Heading, Notice } from "@/components/auth/auth-ui";
import { SignInForm } from "@/components/auth/sign-in-form";
import { homeFor } from "@/domain/auth-policy";
import { getSignInState, nextSignInStep } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env/public";

// Messages shown above the form, chosen by ?reason= in the address.
const REASONS: Record<string, { tone: "info" | "bad" | "ok"; title: string; body?: string }> = {
  timeout: {
    tone: "info",
    title: "Your session has ended",
    body: "For your security, you were signed out after a period of inactivity. Please sign in again to continue. Any unsaved changes have been lost.",
  },
  "signed-out": { tone: "ok", title: "You have signed out." },
  "password-changed": { tone: "ok", title: "Password saved.", body: "Sign in with your new password and a code from Microsoft Authenticator." },
  "codes-locked": {
    tone: "bad",
    title: "Too many incorrect codes.",
    body: "For security, you have been signed out. Wait 10 minutes, then sign in again. If you did not do this, tell your Staff Admin now.",
  },
  "new-phone": {
    tone: "ok",
    title: "Ready for your new phone.",
    body: "Sign in again, then scan the new QR code with Microsoft Authenticator on your new phone.",
  },
  "no-access": { tone: "bad", title: "This account does not have access.", body: "Ask a Staff Admin to check your account." },
};

// Step 1 of sign-in: email and password.
export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <Suspense fallback={<Heading title="Sign in" />}>
      <SignIn searchParams={searchParams} />
    </Suspense>
  );
}

async function SignIn({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  // Decide on every request, so a settings change shows up without a rebuild.
  await connection();

  // Not configured yet: explain instead of showing a form that cannot work.
  if (!isSupabaseConfigured()) {
    return (
      <>
        <Heading title="Sign in" />
        <Notice tone="bad" title="The system is not set up yet.">
          Supabase settings are missing. See docs/setup-guide.md, Part 2.
        </Notice>
      </>
    );
  }

  // Someone already fully signed in has nothing to do here.
  const state = await getSignInState();
  if (state?.profile && !nextSignInStep(state)) redirect(homeFor(state.profile.role));

  // Read the optional message and the page to return to afterwards.
  const params = await searchParams;
  const reason = typeof params.reason === "string" ? REASONS[params.reason] : undefined;
  const next = typeof params.next === "string" ? params.next : undefined;

  return (
    <>
      <Heading title="Sign in">Enter your work email and password to access the system.</Heading>
      {reason ? (
        <Notice tone={reason.tone} title={reason.title}>
          {reason.body}
        </Notice>
      ) : null}
      <SignInForm next={next} />
    </>
  );
}
