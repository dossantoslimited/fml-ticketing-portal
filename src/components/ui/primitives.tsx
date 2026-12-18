import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/format";

// ---------- Chip: the design system's status label ----------

export type Tone = "ok" | "warn" | "bad" | "na" | "ind" | "info" | "co";

// Background and text colour for each tone.
const TONE: Record<Tone, string> = {
  ok: "bg-ok-bg text-ok",
  warn: "bg-warn-bg text-warn",
  bad: "bg-bad-bg text-bad",
  na: "bg-na-bg text-na",
  ind: "bg-ind-bg text-ind",
  info: "bg-info-bg text-info",
  co: "bg-na-bg text-body",
};

// Small coloured status label.
export function Chip({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold", TONE[tone], className)}>
      {children}
    </span>
  );
}

// ---------- Buttons ----------

type Variant = "primary" | "secondary";
type Size = "md" | "sm";

// Class names for a button or a link styled as a button.
export function buttonClass(variant: Variant = "secondary", size: Size = "md") {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-lg border font-semibold whitespace-nowrap no-underline transition-colors",
    size === "md" ? "min-h-10 px-3.5 text-sm" : "min-h-8 px-2.5 text-[13px]",
    variant === "primary"
      ? "border-action bg-action text-white hover:bg-action-hover hover:border-action-hover"
      : "border-field bg-white text-body hover:border-action hover:text-action",
  );
}

// A link that looks like a button.
export function ButtonLink({ variant, size, className, ...props }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link {...props} className={cn(buttonClass(variant, size), className)} />;
}

// ---------- Card and table ----------

// White panel with a border, used around every table.
export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section {...props} className={cn("rounded-lg border border-line bg-white", className)} />;
}

// Card title, with optional controls on the right.
export function CardHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </div>
  );
}

/** Wraps a data table so it scrolls sideways on small screens instead of breaking the layout. */
export function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
      <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm tabular-nums">{children}</table>
    </div>
  );
}

// Shared table cell styles: column headings, row headings and ordinary cells.
export const th = "border-b border-line bg-head px-3.5 py-2.5 text-left text-xs font-semibold text-muted";
export const rowTh = "border-b border-line-soft bg-white px-3.5 py-3 text-left text-sm font-semibold text-ink align-middle group-last:border-b-0";
export const td = "border-b border-line-soft px-3.5 py-2.5 align-middle group-last:border-b-0";

// Grey placeholder bar shown while content loads.
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("block h-3.5 animate-pulse rounded bg-line-soft motion-reduce:animate-none", className)} />;
}

// Page title, optional subtitle and optional buttons.
export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{title}</h1>
        {sub ? <p className="text-[13px] text-muted">{sub}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}
