"use client";

import { buttonClass } from "@/components/ui/primitives";

// Shown if a staff page fails to load. Error details go to the server log, never to the page.
export default function ScreenError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-bad-bg px-4 py-3 text-bad-ink">
      <span className="min-w-60 flex-1">
        <strong>Unable to load this page.</strong> Check your connection, then try again.
      </span>
      <button type="button" onClick={reset} className={buttonClass("secondary", "sm")}>
        Try again
      </button>
    </div>
  );
}
