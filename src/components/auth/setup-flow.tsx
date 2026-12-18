"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { buttonClass } from "@/components/ui/primitives";
import { cn } from "@/lib/format";
import { beginSetup, confirmSetup } from "@/server/auth/actions/setup";
import type { SetupStart } from "@/server/auth/form-state";
import { Heading, Notice, labelClass, primaryButtonClass } from "./auth-ui";
import { BackToSignIn } from "./back-to-sign-in";
import { CodeInput } from "./code-input";

// First sign-in: scan the QR code, confirm one code, then save the backup codes.
export function SetupFlow() {
  const [start, setStart] = useState<SetupStart | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  // Ask the server for a QR code once, when the screen opens.
  useEffect(() => {
    let active = true;
    beginSetup().then((result) => {
      if (active) setStart(result);
    });
    return () => {
      active = false;
    };
  }, []);

  // Confirmed: show the backup codes instead.
  if (codes) return <BackupCodesList codes={codes} />;

  // Sends the typed code to the server and moves on when it is right.
  const confirm = (form: FormData) =>
    startTransition(async () => {
      if (!start || "error" in start) return;
      const result = await confirmSetup(start.factorId, String(form.get("code") ?? ""));
      if ("error" in result) setError(result.error);
      else setCodes(result.codes);
    });

  return (
    <>
      <Heading title="Set up verification">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">First sign-in</p>
        Two-step verification is required for every account. You need <strong>Microsoft Authenticator</strong> on your phone. It is free from the
        App Store or Google Play.
      </Heading>

      {/* Loading, a set-up problem, or the QR code and code field. */}
      {!start ? (
        <p role="status" className="text-[13px] text-muted">
          Preparing your QR code…
        </p>
      ) : "error" in start ? (
        <Notice tone="bad">{start.error}</Notice>
      ) : (
        <form action={confirm} noValidate className="flex flex-col gap-4">
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-[13px]">
            <li>In Microsoft Authenticator, tap +, then choose Other account.</li>
            <li>Scan this QR code with the app.</li>
          </ol>

          {/* Supabase supplies the QR code as an image address. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={start.qr} alt="QR code for Microsoft Authenticator" width={180} height={180} className="self-center rounded-lg border border-line p-2" />

          {/* Manual key, grouped in fours so it is easier to type. */}
          <p className="text-[13px] text-muted">
            Cannot scan? Enter this key manually:{" "}
            <code className="font-mono font-semibold break-all text-ink">{start.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
          </p>

          {error ? <Notice tone="bad">{error}</Notice> : null}
          <label className={labelClass}>
            Enter the 6-digit code the app shows
            <CodeInput invalid={!!error} />
          </label>
          <button type="submit" disabled={pending} className={primaryButtonClass}>
            {pending ? "Checking…" : "Verify and continue"}
          </button>
        </form>
      )}

      <div className="mt-5 border-t border-line-soft pt-4">
        <BackToSignIn />
      </div>
    </>
  );
}

// Final step: the backup codes, shown once, with download and print.
function BackupCodesList({ codes }: { codes: string[] }) {
  const [saved, setSaved] = useState(false);
  const fileText = `Fourche Maline backup codes\nEach code works once.\n\n${codes.join("\n")}\n`;

  return (
    <>
      <Heading title="Save your backup codes">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">First sign-in: final step</p>
        Use a backup code if you cannot access Microsoft Authenticator. Each code works once. Store them somewhere safe and private, not on a shared
        computer.
      </Heading>

      {/* The codes themselves. */}
      <ul aria-label="Backup codes" className="mb-4 grid grid-cols-2 gap-2 rounded-lg bg-page p-3 font-mono text-sm font-semibold tracking-wider text-ink">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>

      {/* Ways to keep a copy. */}
      <div className="mb-4 flex gap-2">
        <a
          href={`data:text/plain;charset=utf-8,${encodeURIComponent(fileText)}`}
          download="fourche-maline-backup-codes.txt"
          className={cn(buttonClass("secondary", "sm"), "flex-1")}
        >
          Download
        </a>
        <button type="button" onClick={() => window.print()} className={cn(buttonClass("secondary", "sm"), "flex-1 cursor-pointer")}>
          Print
        </button>
      </div>

      {/* The person must confirm they saved them before moving on. */}
      <label className="mb-4 flex items-start gap-2 text-[13px]">
        <input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} className="mt-0.5 h-4 w-4" />
        I have saved these codes. They will not be shown again.
      </label>
      <Link
        href="/"
        aria-disabled={!saved}
        onClick={(event) => !saved && event.preventDefault()}
        className={cn(primaryButtonClass, !saved && "pointer-events-none opacity-45")}
      >
        Continue to dashboard
      </Link>
    </>
  );
}
