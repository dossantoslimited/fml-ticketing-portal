import { Suspense } from "react";
import { Heading, Notice } from "@/components/auth/auth-ui";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

// "Forgot password": request a reset link by email.
export default function ForgotPage({ searchParams }: PageProps<"/sign-in/forgot">) {
  return (
    <>
      <Heading title="Reset your password">Enter your registered work email address. We will send you a secure link to reset your password.</Heading>
      <Suspense fallback={null}>
        <ExpiredLinkNotice searchParams={searchParams} />
      </Suspense>
      <ForgotPasswordForm />
    </>
  );
}

// Shown when someone arrives from a reset link that has expired or was already used.
async function ExpiredLinkNotice({ searchParams }: { searchParams: PageProps<"/sign-in/forgot">["searchParams"] }) {
  if ((await searchParams).expired !== "1") return null;
  return (
    <Notice tone="bad" title="This link is no longer valid">
      Reset links expire after 30 minutes and work only once. This one has expired or has already been used. Send a new link below.
    </Notice>
  );
}
