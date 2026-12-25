import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Empty } from "@/components/accounts/passenger-profile";
import { TableSkeleton } from "@/components/trips/trip-table";
import { ButtonLink, Card, Chip, PageHeader, TableWrap, rowTh, td, th, type Tone } from "@/components/ui/primitives";
import { DOCUMENT_TABS, EXPIRY_BANDS, type DocumentListRow, type DocumentTab, type ExpiryBand } from "@/data/document-views";
import { listDocuments } from "@/data/documents";
import { DOCUMENT_STATUS_LABEL } from "@/domain/documents";
import { cn, formatDate } from "@/lib/format";

export const metadata: Metadata = { title: "Documents" };

// Colour of each status chip.
const STATUS_TONE: Record<DocumentListRow["status"], Tone> = { expired: "bad", expiring_soon: "warn", valid: "ok", not_verified: "na", superseded: "na" };

// Documents: expiry overview, then current documents by tab, or superseded ones.
export default function DocumentsPage({ searchParams }: PageProps<"/documents">) {
  return (
    <>
      <PageHeader
        title="Document hub"
        sub="Passports, Ghana Cards, visas and permits for everyone on file."
        actions={
          <ButtonLink href="/intake" variant="primary">
            Upload document
          </ButtonLink>
        }
      />
      <Suspense fallback={<Card><TableSkeleton rows={8} label="Loading documents" /></Card>}>
        <DocumentsContent searchParams={searchParams} />
      </Suspense>
      <p className="text-[13px] text-muted">Agency policy: a document counts as expiring soon within its warning period, set by a Staff Admin in Settings → Document rules. Visas and permits count as expiring soon within 3 months. Airline and destination rules may differ.</p>
    </>
  );
}

async function DocumentsContent({ searchParams }: { searchParams: PageProps<"/documents">["searchParams"] }) {
  const sp = await searchParams;
  const tab: DocumentTab = DOCUMENT_TABS.some((t) => t.key === sp.tab) ? (sp.tab as DocumentTab) : "action";
  const band = tab !== "superseded" && EXPIRY_BANDS.some((b) => b.key === sp.band) ? (sp.band as ExpiryBand) : undefined;
  const list = await listDocuments(tab, band);

  // Keeps the tab when choosing a band and the band when choosing a tab.
  const href = (next: { tab?: DocumentTab; band?: ExpiryBand }) => {
    const params = new URLSearchParams();
    const t = next.tab ?? tab;
    if (t !== "action") params.set("tab", t);
    if (next.band && t !== "superseded") params.set("band", next.band);
    const query = params.toString();
    return `/documents${query ? `?${query}` : ""}`;
  };
  const bandLabel = EXPIRY_BANDS.find((b) => b.key === band)?.label;

  return (
    <>
      <section aria-label="Expiry overview" className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr))]">
        {EXPIRY_BANDS.map((b) => {
          const on = band === b.key;
          return (
            <Link
              key={b.key}
              href={on ? href({}) : href({ tab: tab === "superseded" ? "action" : tab, band: b.key })}
              aria-current={on ? "true" : undefined}
              className={cn(
                "flex flex-col gap-1 rounded-xl border bg-white p-4 text-inherit no-underline hover:border-action",
                on ? "border-action bg-info-bg" : "border-line",
              )}
            >
              <span className="text-[13px] text-muted">{b.label}</span>
              <span className={cn("text-[28px] font-bold", b.key === "expired" && list.bandCounts[b.key] ? "text-bad" : "text-ink")}>{list.bandCounts[b.key]}</span>
            </Link>
          );
        })}
      </section>

      <Card className="flex flex-col">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <nav aria-label="Filter documents" className="flex flex-wrap gap-1.5">
            {DOCUMENT_TABS.map((t) => (
              <Link
                key={t.key}
                href={href({ tab: t.key, band })}
                aria-current={tab === t.key ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-8 items-center rounded-lg border px-3 text-[13px] font-semibold no-underline",
                  tab === t.key ? "border-nav bg-nav text-white" : "border-field bg-white text-body hover:border-action",
                )}
              >
                {t.label}
                {t.key === "action" ? ` (${list.actionCount})` : ""}
              </Link>
            ))}
          </nav>
          {bandLabel ? (
            <span className="text-[13px] text-muted">
              Showing {bandLabel.toLowerCase()}.{" "}
              <Link href={href({})} className="font-semibold">
                Clear filter
              </Link>
            </span>
          ) : null}
        </div>
        {list.rows.length ? (
          <TableWrap label="Documents">
            <thead>
              <tr>
                <th scope="col" className={cn(th, "w-[22%]")}>Name</th>
                <th scope="col" className={cn(th, "w-[20%]")}>Company</th>
                <th scope="col" className={cn(th, "w-[11%]")}>Type</th>
                <th scope="col" className={cn(th, "w-[12%]")}>Number</th>
                <th scope="col" className={cn(th, "w-[11%]")}>Expires</th>
                <th scope="col" className={cn(th, "w-[11%]")}>Status</th>
                <th scope="col" className={cn(th, "w-[13%]")}>Action</th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((r) => (
                <tr key={r.id} className="group">
                  <th scope="row" className={rowTh}>
                    <Link href={`/${r.isCustomer ? "customers" : "passengers"}/${r.passengerId}`} className="text-ink no-underline hover:text-action hover:underline">
                      {r.holder}
                    </Link>
                  </th>
                  <td className={td}>{r.account}</td>
                  <td className={td}>{r.label}</td>
                  <td className={cn(td, "font-mono text-[13px]")}>{r.numberMasked ?? <span className="text-muted">Not on file</span>}</td>
                  <td className={td}>{r.expiresOn ? formatDate(r.expiresOn) : <span className="text-muted">Not on file</span>}</td>
                  <td className={td}>
                    <Chip tone={STATUS_TONE[r.status]}>{r.status === "superseded" ? "Superseded" : DOCUMENT_STATUS_LABEL[r.status]}</Chip>
                  </td>
                  <td className={td}>
                    <span className="flex flex-col gap-1">
                      {r.hasFile ? (
                        <a href={`/documents/${r.id}/file`} target="_blank" rel="noopener noreferrer" className="text-[13px] font-semibold" aria-label={`Open ${r.holder}'s ${r.label} file (opens in a new tab)`}>
                          Open file
                        </a>
                      ) : null}
                      {r.status === "superseded" ? (
                        <span className="text-[13px] text-muted">Replaced{r.supersededAt ? ` ${formatDate(r.supersededAt)}` : " by a renewal"}</span>
                      ) : r.status === "valid" ? null : (
                        <Link href={r.type === "visa" || r.type === "permit" ? `/${r.isCustomer ? "customers" : "passengers"}/${r.passengerId}` : `/intake?passenger=${r.passengerId}`} className="text-[13px] font-semibold">
                          {r.type === "visa" || r.type === "permit" ? "Add renewal" : "Upload new"}
                        </Link>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
        ) : (
          <Empty>{tab === "action" && !band ? "No documents need action. Expired and soon-expiring documents appear here." : "No documents match this filter."}</Empty>
        )}
      </Card>
    </>
  );
}
