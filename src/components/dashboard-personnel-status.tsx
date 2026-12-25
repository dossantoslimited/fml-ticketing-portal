"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusChip, basisText } from "@/components/accounts/category-ui";
import { Card, TableWrap, buttonClass, rowTh, td, th } from "@/components/ui/primitives";
import type { PersonnelStatusRow } from "@/data/views";
import { CATEGORIES, CATEGORY_GROUP, IN_GHANA, STATUSES_FOR, STATUS_LABEL, type PersonnelCategory, type PersonnelStatus } from "@/domain/personnel";
import { cn } from "@/lib/format";

// Rows shown before "Show all".
const FIRST = 10;

/**
 * Personnel status on Home: who is in Ghana, travelling or away, worked out from their flights.
 * Pick a group, then a status; search by name or company.
 */
export function PersonnelStatusCard({ rows, uncategorised }: { rows: PersonnelStatusRow[]; uncategorised: number }) {
  // Starts on the first group that has people.
  const [group, setGroup] = useState<PersonnelCategory>(CATEGORIES.find((c) => rows.some((r) => r.category === c)) ?? "expatriate");
  const [status, setStatus] = useState<PersonnelStatus | "all">("all");
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);

  const inGroup = rows.filter((r) => r.category === group);
  const needle = q.trim().toLowerCase();
  const found = inGroup.filter((r) => (status === "all" || r.status === status) && (!needle || r.name.toLowerCase().includes(needle) || r.company.toLowerCase().includes(needle)));
  const shown = showAll ? found : found.slice(0, FIRST);
  const inGhana = rows.filter((r) => IN_GHANA.has(r.status)).length;

  const tab = (on: boolean) =>
    cn("inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 text-[13px] font-semibold", on ? "border-nav bg-nav text-white" : "border-field bg-white text-body hover:border-action hover:text-action");
  const chip = (on: boolean) =>
    cn("inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[13px] font-semibold", on ? "border-action bg-info-bg text-action" : "border-transparent text-muted hover:text-ink");

  return (
    <Card aria-labelledby="personnel-status" className="flex flex-col">
      <div className="flex flex-wrap items-end justify-between gap-3 px-4 pt-3.5 pb-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="personnel-status" className="text-base font-semibold">Personnel status</h2>
          <p className="text-[13px] text-muted">
            <strong className="text-ink">{inGhana} of {rows.length}</strong> personnel are in Ghana, based on their flights.
          </p>
        </div>
        <label className="flex min-h-10 w-full max-w-[260px] items-center gap-2 rounded-lg border border-field bg-white px-2.5 focus-within:border-action">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5A6577" strokeWidth={2}>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search Personnel status" placeholder="Search personnel" className="min-w-0 flex-1 border-0 bg-transparent text-sm outline-none" />
        </label>
      </div>

      <div className="flex flex-col gap-2 border-b border-line px-4 pb-3">
        <div role="group" aria-label="Group" className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={c === group}
              onClick={() => {
                setGroup(c);
                setStatus("all");
                setShowAll(false);
              }}
              className={tab(c === group)}
            >
              {CATEGORY_GROUP[c]}
              <span className={cn("rounded-md px-1.5 text-xs tabular-nums", c === group ? "bg-nav-active" : "bg-na-bg text-na")}>{rows.filter((r) => r.category === c).length}</span>
            </button>
          ))}
        </div>
        <div role="group" aria-label="Status" className="flex flex-wrap gap-1">
          {(["all", ...STATUSES_FOR[group]] as const).map((s) => (
            <button key={s} type="button" aria-pressed={s === status} onClick={() => setStatus(s)} className={chip(s === status)}>
              {s === "all" ? "All" : STATUS_LABEL[s]}
              <span className="tabular-nums">{s === "all" ? inGroup.length : inGroup.filter((r) => r.status === s).length}</span>
            </button>
          ))}
        </div>
      </div>

      {shown.length ? (
        <TableWrap label="Personnel status">
          <thead>
            <tr>
              <th scope="col" className={cn(th, "w-[26%]")}>Name</th>
              <th scope="col" className={cn(th, "w-[22%]")}>Company</th>
              <th scope="col" className={cn(th, "w-[16%]")}>Status</th>
              <th scope="col" className={cn(th, "w-[36%]")}>Flight details</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className="group">
                <th scope="row" className={rowTh}>
                  <Link href={`/${r.category === "walk_in" ? "customers" : "passengers"}/${r.id}`} className="text-ink no-underline hover:text-action hover:underline">
                    {r.name}
                  </Link>
                </th>
                <td className={td}>{r.company}</td>
                <td className={td}>
                  <StatusChip status={r.status} />
                </td>
                <td className={cn(td, "text-[13px]", !r.basis && "text-muted")}>{basisText(r)}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <p className="p-6 text-center text-muted">{inGroup.length ? "Nobody matches." : `No ${CATEGORY_GROUP[group]} on file yet.`}</p>
      )}

      {found.length > FIRST || uncategorised ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft px-4 py-3 text-[13px] text-muted">
          {uncategorised ? (
            <span>
              {uncategorised === 1 ? "1 person is" : `${uncategorised} people are`} not shown because no category is set. Open them in <Link href="/passengers">Personnel</Link>, click Edit, and choose Expatriate or Local.
            </span>
          ) : (
            <span />
          )}
          {found.length > FIRST ? (
            <button type="button" onClick={() => setShowAll((v) => !v)} className={cn(buttonClass("secondary", "sm"), "cursor-pointer")}>
              {showAll ? "Show fewer" : `Show all ${found.length}`}
            </button>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
