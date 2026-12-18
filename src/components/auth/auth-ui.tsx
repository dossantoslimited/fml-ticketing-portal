import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/primitives";
import { cn } from "@/lib/format";
import type { FormState } from "@/server/auth/form-state";

// Building blocks shared by every sign-in screen.

// Shared styles for fields, labels and the main button.
export const inputClass =
  "min-h-11 w-full rounded-lg border border-field bg-white px-3 text-sm text-body outline-none focus-visible:border-action focus-visible:outline-2 focus-visible:outline-action aria-[invalid=true]:border-bad";
export const labelClass = "flex flex-col gap-1.5 text-[13px] font-semibold text-ink";
export const primaryButtonClass = cn(buttonClass("primary"), "w-full min-h-11 cursor-pointer disabled:cursor-wait disabled:opacity-60");

// Page title with an optional line of explanation underneath.
export function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-1.5">
      <h1 className="text-xl font-bold">{title}</h1>
      {children ? <div className="text-[13px] leading-relaxed text-muted">{children}</div> : null}
    </div>
  );
}

// Coloured message box. Errors are announced straight away to screen readers.
export function Notice({ tone, title, children }: { tone: "info" | "bad" | "ok"; title?: string; children?: ReactNode }) {
  const colours = { info: "bg-info-bg text-info", bad: "bg-bad-bg text-bad-ink", ok: "bg-ok-bg text-ok" }[tone];
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={cn("mb-4 rounded-lg px-3.5 py-3 text-[13px] leading-relaxed", colours)}>
      {title ? <strong className="block">{title}</strong> : null}
      {children}
    </div>
  );
}

// Shows the error (and any warning) a form submission came back with.
export function FormError({ state }: { state: FormState }) {
  if (!state?.error) return null;
  return (
    <Notice tone="bad" title={state.error}>
      {state.warning}
    </Notice>
  );
}

// Small text-style link button used under the forms.
export const textLinkClass = "self-start text-[13px] font-semibold text-action";
