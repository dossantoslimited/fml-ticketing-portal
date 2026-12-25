import Link from "next/link";
import { Chip, type Tone } from "@/components/ui/primitives";
import { CATEGORY_LABEL, STATUS_LABEL, type PersonnelCategory, type PersonnelStatus, type Whereabouts } from "@/domain/personnel";
import { cn, formatDate } from "@/lib/format";

// Labels and tabs for Expatriates, Local and Walk-ins, shared by every screen that shows people.

/** "Expatriate", "Local" or "Walk-in" in plain text, as in the design; "Not set" stands out because it needs fixing. */
export function CategoryLabel({ category }: { category?: PersonnelCategory }) {
  return category ? <span>{CATEGORY_LABEL[category]}</span> : <Chip tone="warn">Not set</Chip>;
}

const STATUS_TONE: Record<PersonnelStatus, Tone> = {
  in_country: "ok",
  on_site: "ok",
  off_site: "ok",
  in_transit: "info",
  home_country: "co",
  outside_country: "co",
  unknown: "na",
};

export function StatusChip({ status }: { status: PersonnelStatus }) {
  return <Chip tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Chip>;
}

/** Where the status comes from: "Last flight: CDG → ACC, 05 Dec 2026". */
export function basisText({ basis }: Whereabouts): string {
  if (!basis) return "No flights on file";
  const label = { last: "Last flight", current: "Travelling now", next: "Next flight" }[basis.kind];
  return `${label}: ${basis.route}, ${formatDate(basis.on)}`;
}

/** A row of filter tabs with counts. Each tab is a link, so it has its own address. */
export function FilterTabs({ label, tabs }: { label: string; tabs: { label: string; count?: number; href: string; on: boolean }[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-1.5">
      {tabs.map((t) => (
        <Link
          key={t.label}
          href={t.href}
          aria-current={t.on ? "page" : undefined}
          className={cn(
            "inline-flex min-h-[38px] items-center gap-2 rounded-lg border px-3 text-[13px] font-semibold no-underline",
            t.on ? "border-nav bg-nav text-white" : "border-field bg-white text-body hover:border-action hover:text-action",
          )}
        >
          {t.label}{" "}
          {t.count === undefined ? null : <span className={cn("rounded-md px-1.5 text-xs tabular-nums", t.on ? "bg-nav-active" : "bg-na-bg text-na")}>{t.count}</span>}
        </Link>
      ))}
    </nav>
  );
}
