import Link from "next/link";
import { Card, TableWrap, rowTh, td, th } from "@/components/ui/primitives";
import type { ComplianceCell, ComplianceRow } from "@/data/account-views";
import { cn, formatDate } from "@/lib/format";
import { DocStatusChip } from "./account-ui";
import { CategoryLabel } from "./category-ui";

/**
 * Compliance report: which documents each of a client's active people has on file, and their state.
 * It shows what is on file. It does not decide who needs a visa or permit: staff do.
 */
export function ComplianceReport({ clientName, rows }: { clientName: string; rows: ComplianceRow[] }) {
  const columns = [
    ["passport", "Passport"],
    ["ghanaCard", "Ghana Card"],
    ["visa", "Visa"],
    ["permit", "Permit"],
  ] as const;
  return (
    <Card className="flex flex-col">
      <div className="flex flex-col gap-0.5 px-4 py-3.5">
        <h2 className="text-base font-semibold">Compliance report for {clientName}</h2>
        <p className="text-[13px] text-muted">What is on file for each active person. Where someone has several visas or permits, the one that lasts longest is shown.</p>
      </div>
      {rows.length ? (
        <TableWrap label="Compliance report">
          <thead>
            <tr>
              <th scope="col" className={cn(th, "w-[22%]")}>Name</th>
              <th scope="col" className={cn(th, "w-[12%]")}>Category</th>
              {columns.map(([key, label]) => (
                <th key={key} scope="col" className={cn(th, "w-[16.5%]")}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="group">
                <th scope="row" className={rowTh}>
                  <Link href={`/passengers/${r.id}`} className="text-ink no-underline hover:text-action hover:underline">
                    {r.name}
                  </Link>
                </th>
                <td className={td}>
                  <CategoryLabel category={r.category} />
                </td>
                {columns.map(([key]) => (
                  <td key={key} className={td}>
                    <Cell cell={r[key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : (
        <p className="px-4 pb-5 text-center text-muted">No active personnel for this client yet.</p>
      )}
    </Card>
  );
}

function Cell({ cell }: { cell: ComplianceCell }) {
  if (!cell) return <span className="text-[13px] text-muted">None on file</span>;
  return (
    <span className="flex flex-col items-start gap-1">
      <DocStatusChip status={cell.status} />
      {cell.expiresOn ? <span className="text-xs text-muted">{formatDate(cell.expiresOn)}</span> : null}
    </span>
  );
}
