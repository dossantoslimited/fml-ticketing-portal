import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { inputClass } from "@/components/accounts/account-ui";
import { Card, Chip, PageHeader, Skeleton, TableWrap, buttonClass, rowTh, td, th } from "@/components/ui/primitives";
import { activityFilters, listActivity } from "@/data/activity";
import type { ActivityFilters } from "@/data/activity-views";
import { ACTIVITY_GROUPS, ACTIVITY_RANGES } from "@/domain/activity";
import { cn, formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Activity log" };

// The activity log: who did what, and when. Only IT can open it (decided 2026-12-22).
export default function ActivityPage({ searchParams }: PageProps<"/activity">) {
  return (
    <>
      <PageHeader title="Activity log" sub="Entries are permanent and cannot be edited or deleted. Document contents are never recorded." />
      <p className="rounded-lg bg-info-bg px-4 py-3 text-[13px] text-info">
        Passenger names and record details are hidden. Record references and outcomes are shown for troubleshooting.
      </p>
      <Suspense fallback={<LogSkeleton />}>
        <Log searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Log({ searchParams }: { searchParams: PageProps<"/activity">["searchParams"] }) {
  const filters = activityFilters(await searchParams);
  const { rows, total, pages, users } = await listActivity(filters);

  return (
    <>
      {/* Filters: a plain form, so they also work without JavaScript and can be bookmarked. */}
      <form method="get" className="flex flex-wrap items-end gap-3" aria-label="Filter the activity log">
        <Select label="Action type" name="type" value={filters.group} options={[{ id: "all", label: "All actions" }, ...ACTIVITY_GROUPS]} />
        <Select label="User" name="user" value={filters.user} options={[{ id: "all", label: "All users" }, { id: "none", label: "Not signed in" }, ...users.map((u) => ({ id: u.id, label: u.name }))]} />
        <Select label="Date range" name="range" value={filters.range} options={ACTIVITY_RANGES} />
        <button type="submit" className={cn(buttonClass("primary"), "cursor-pointer")}>
          Show
        </button>
        <span className="ml-auto text-[13px] text-muted">
          {total === 1 ? "1 entry" : `${total} entries`}
        </span>
      </form>

      {rows.length === 0 ? (
        <Card className="p-6 text-center text-[13px] text-muted">No activity matches these filters.</Card>
      ) : (
        <TableWrap label="Activity log">
          <thead>
            <tr>
              <th scope="col" className={th}>Time</th>
              <th scope="col" className={th}>User</th>
              <th scope="col" className={th}>Action</th>
              <th scope="col" className={th}>Record type</th>
              <th scope="col" className={th}>Record</th>
              <th scope="col" className={th}>Outcome</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="group">
                <td className={cn(td, "font-mono text-xs whitespace-nowrap")}>{formatDateTime(r.at)}</td>
                <td className={td}>{r.user}</td>
                <th scope="row" className={rowTh}>
                  <span className="flex flex-col">
                    {r.action}
                    {r.note ? <span className="text-xs font-normal text-muted">{r.note}</span> : null}
                  </span>
                </th>
                <td className={cn(td, "text-[13px] text-muted")}>{r.recordType}</td>
                <td className={cn(td, "font-mono text-xs")}>{r.record}</td>
                <td className={td}>
                  <Chip tone={r.outcome === "failed" ? "bad" : "ok"}>{r.outcome === "failed" ? "Failed" : "Success"}</Chip>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      )}

      {pages > 1 ? <Pager filters={filters} pages={pages} /> : null}
    </>
  );
}

function Select({ label, name, value, options }: { label: string; name: string; value: string; options: { id: string; label: string }[] }) {
  return (
    <label className="flex min-w-[180px] flex-col gap-1.5 text-[13px] font-semibold text-ink">
      {label}
      <select name={name} defaultValue={value} className={inputClass}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

// Newer / Older page links that keep the filters.
function Pager({ filters, pages }: { filters: ActivityFilters; pages: number }) {
  const href = (page: number) => {
    const q = new URLSearchParams({ type: filters.group, user: filters.user, range: filters.range, page: String(page) });
    return `/activity?${q}`;
  };
  const link = cn(buttonClass("secondary", "sm"));
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 text-[13px]">
      {filters.page > 1 ? <Link href={href(filters.page - 1)} className={link}>Newer</Link> : <span />}
      <span className="text-muted">
        Page {filters.page} of {pages}
      </span>
      {filters.page < pages ? <Link href={href(filters.page + 1)} className={link}>Older</Link> : <span />}
    </nav>
  );
}

function LogSkeleton() {
  return (
    <Card className="flex flex-col gap-3 p-5" aria-busy="true">
      <span className="sr-only" role="status">
        Loading the activity log
      </span>
      {["w-3/4", "w-2/3", "w-4/5", "w-1/2", "w-3/5"].map((w) => (
        <Skeleton key={w} className={w} />
      ))}
    </Card>
  );
}
