import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Chip, buttonClass, type Tone } from "@/components/ui/primitives";
import { PASSENGER_DOC_STATUS_LABEL, type PassengerDocStatus } from "@/domain/accounts";
import { cn } from "@/lib/format";
import { PAGE_SIZE } from "@/data/account-views";
import type { AccountFormState } from "@/server/accounts/form-state";

// Building blocks shared by the client, passenger and customer screens.

// ---------- form pieces ----------

// Field styles: a red border when the field has an error.
export const inputClass =
  "min-h-10 w-full rounded-lg border border-field bg-white px-3 text-sm text-body outline-none focus-visible:border-action focus-visible:outline-2 focus-visible:outline-action aria-[invalid=true]:border-bad aria-[invalid=true]:border-[1.5px]";

/** A labelled input with its error message underneath, linked for screen readers. */
export function Field({
  label,
  name,
  state,
  defaultValue,
  hint,
  className,
  ...input
}: {
  label: string;
  name: string;
  state?: AccountFormState;
  defaultValue?: string;
  hint?: string;
  className?: string;
} & Omit<ComponentProps<"input">, "name" | "defaultValue" | "className">) {
  const error = state?.fields?.[name];
  // After a failed save, show what the person typed rather than the original value.
  const value = state?.values?.[name] ?? defaultValue ?? "";
  const errorId = `${name}-error`;
  return (
    <label className={cn("flex flex-col gap-1.5 text-[13px] font-semibold text-ink", className)}>
      {label}
      <input
        name={name}
        defaultValue={value}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={inputClass}
        {...input}
      />
      {hint && !error ? <span className="text-xs font-normal text-muted">{hint}</span> : null}
      {error ? (
        <span id={errorId} className="text-xs font-medium text-bad">
          {error}
        </span>
      ) : null}
    </label>
  );
}

/** The form-wide error, or the "saved" confirmation, from the last submission. */
export function FormMessage({ state }: { state?: AccountFormState }) {
  if (state?.error) {
    return (
      <p role="alert" className="rounded-lg bg-bad-bg px-3.5 py-2.5 text-[13px] text-bad-ink">
        {state.error}
      </p>
    );
  }
  if (state?.saved) {
    return (
      <p role="status" className="text-[13px] font-semibold text-ok">
        {state.saved}
      </p>
    );
  }
  return null;
}

// Main and secondary form buttons. Disabled while saving.
export const saveButtonClass = cn(buttonClass("primary"), "cursor-pointer disabled:cursor-wait disabled:opacity-60");
export const cancelButtonClass = cn(buttonClass("secondary"), "cursor-pointer");

// ---------- page pieces ----------

/** "← Back to clients" link above a page title. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 self-start py-1 text-[13px] font-semibold text-action no-underline">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d="M19 12H5M12 19l-7-7 7-7" />
      </svg>
      {children}
    </Link>
  );
}

/** Breadcrumb trail. The last entry is the current page and is not a link. */
export function Breadcrumb({ trail }: { trail: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-[13px] text-muted">
      {trail.map((step, i) => (
        <span key={step.label + i}>
          {i > 0 ? " / " : null}
          {step.href ? <Link href={step.href}>{step.label}</Link> : <span aria-current="page">{step.label}</span>}
        </span>
      ))}
    </nav>
  );
}

/** A search box that works without JavaScript: it submits the page's address with ?q=. */
export function SearchBox({ action, label, placeholder, q, hidden }: { action: string; label: string; placeholder: string; q: string; hidden?: Record<string, string> }) {
  return (
    <form action={action} role="search" className="flex w-full max-w-[360px] min-w-[220px] flex-1">
      {Object.entries(hidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <label className="flex min-h-10 flex-1 items-center gap-2 rounded-lg border border-field bg-white px-2.5 focus-within:border-action">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5A6577" strokeWidth={2}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input type="search" name="q" defaultValue={q} aria-label={label} placeholder={placeholder} className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none" />
      </label>
    </form>
  );
}

/** "1–25 of 368" with Previous and Next links. */
export function Pager({ page, pages, total, href }: { page: number; pages: number; total: number; href: (page: number) => string }) {
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(page * PAGE_SIZE, total);
  const link = (target: number, label: string, off: boolean) =>
    off ? (
      <span aria-disabled="true" className={cn(buttonClass("secondary", "sm"), "cursor-not-allowed opacity-45")}>
        {label}
      </span>
    ) : (
      <Link href={href(target)} className={buttonClass("secondary", "sm")}>
        {label}
      </Link>
    );
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft px-4 py-3 text-[13px] text-muted">
      <span role="status">{total ? `${from}–${to} of ${total}` : "No results"}</span>
      <span className="flex gap-1.5">
        {link(page - 1, "Previous", page <= 1)}
        {link(page + 1, "Next", page >= pages)}
      </span>
    </div>
  );
}

// Chip colour for each document status.
const DOC_TONE: Record<PassengerDocStatus, Tone> = { valid: "ok", expiring_soon: "warn", expired: "bad", not_verified: "na", missing: "na" };

/** Coloured chip for a passenger's document status. */
export function DocStatusChip({ status }: { status: PassengerDocStatus }) {
  return <Chip tone={DOC_TONE[status]}>{PASSENGER_DOC_STATUS_LABEL[status]}</Chip>;
}

/** "Active" or "Closed" profile chip. */
export function ProfileChip({ closed, long }: { closed: boolean; long?: boolean }) {
  return <Chip tone={closed ? "na" : "ok"}>{closed ? (long ? "Closed profile" : "Closed") : long ? "Active profile" : "Active"}</Chip>;
}

/** One label and value in a details card. */
export function Detail({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", wide && "col-span-2")}>
      <span className="text-xs text-muted">{label}</span>
      <span className="break-words font-semibold text-ink">{children}</span>
    </div>
  );
}

/** A greyed "Not given" for empty values. */
export const NotGiven = () => <span className="font-normal text-muted">Not given</span>;
