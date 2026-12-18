"use client";

import Link from "next/link";
import { Heading, Notice } from "@/components/auth/auth-ui";

// Shown if a sign-in screen fails unexpectedly. Details stay in the server log.
export default function SignInError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <Heading title="Something went wrong" />
      <Notice tone="bad" title="Sign-in is unavailable right now.">
        Check your connection and try again. If it keeps happening, tell your Staff Admin.
      </Notice>
      <div className="flex flex-col gap-2 text-[13px] font-semibold">
        <button type="button" onClick={reset} className="cursor-pointer self-start p-0 text-action">
          Try again
        </button>
        <Link href="/sign-in" className="text-action">
          Back to sign in
        </Link>
      </div>
    </>
  );
}
