import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { Heading } from "@/components/auth/auth-ui";
import { RESET_EMAIL_COOKIE } from "@/lib/auth/cookies";

// Shown after asking for a reset link. The same text appears whether or not the account exists.
export default function SentPage() {
  return (
    <>
      <Heading title="Check your email" />
      <Suspense fallback={<p className="text-[13px]">If an account exists for that address, a reset link has been sent to it.</p>}>
        <SentTo />
      </Suspense>

      {/* What to expect, and what to do if nothing arrives. */}
      <ul className="mt-3 mb-5 flex list-disc flex-col gap-1.5 pl-5 text-[13px] text-muted">
        <li>The link expires in 30 minutes and can be used once. Open it in this browser.</li>
        <li>After resetting, you still need a code from Microsoft Authenticator to sign in.</li>
        <li>Not received it? Check your junk folder, then send a new link.</li>
      </ul>
      <div className="flex flex-col gap-2 text-[13px] font-semibold">
        <Link href="/sign-in/forgot" className="text-action">
          Send a new link
        </Link>
        <Link href="/sign-in" className="text-action">
          Back to sign in
        </Link>
      </div>
    </>
  );
}

// Repeats the address typed on the previous screen, read from a short-lived cookie (never the URL).
async function SentTo() {
  const email = (await cookies()).get(RESET_EMAIL_COOKIE)?.value;
  return (
    <p className="text-[13px]">
      If an account exists for {email ? <strong>{email}</strong> : "that address"}, a reset link has been sent to it.
    </p>
  );
}
