"use client";

import { useState } from "react";
import { cn } from "@/lib/format";
import { inputClass } from "./auth-ui";

// Password field with a show/hide button.
export function PasswordInput({ name, autoComplete, invalid, describedBy }: { name: string; autoComplete: string; invalid?: boolean; describedBy?: string }) {
  const [shown, setShown] = useState(false);

  return (
    <span className="relative flex">
      {/* The field itself; switches between hidden dots and plain text. */}
      <input
        name={name}
        type={shown ? "text" : "password"}
        autoComplete={autoComplete}
        required
        maxLength={128}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn(inputClass, "pr-11")}
      />

      {/* Eye button on the right edge. */}
      <button
        type="button"
        onClick={() => setShown((value) => !value)}
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center text-muted hover:text-ink"
      >
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          {shown ? (
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-10-7-10-7a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24M2 2l20 20" />
          ) : (
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0" />
          )}
        </svg>
      </button>
    </span>
  );
}
