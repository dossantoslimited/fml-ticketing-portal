"use client";

import { useActionState, useState } from "react";
import { Card, CardHeader, Chip, TableWrap, buttonClass, rowTh, td, th, type Tone } from "@/components/ui/primitives";
import type { EntryDocumentRow } from "@/data/account-views";
import { PERMIT_LABEL, type EntryKind, type EntryStatus } from "@/domain/entry-documents";
import { cn, formatDate } from "@/lib/format";
import type { AccountFormState } from "@/server/accounts/form-state";
import { addEntryDocument } from "@/server/documents/entry-actions";
import { Field, FormMessage, cancelButtonClass, inputClass, saveButtonClass } from "./account-ui";
import { DeleteEntryButton } from "./delete-controls";

const STATUS: Record<EntryStatus, [Tone, string]> = {
  valid: ["ok", "Valid"],
  expiring_soon: ["warn", "Expiring soon"],
  expired: ["bad", "Expired"],
  replaced: ["na", "Replaced"],
};

/** "Visas and permits" on a person's page: what is on file, and forms to add more. */
export function EntryDocuments({ rows, passengerId, canDelete, closed }: { rows: EntryDocumentRow[]; passengerId: string; canDelete: boolean; closed: boolean }) {
  const [adding, setAdding] = useState<EntryKind | null>(null);
  const [saved, setSaved] = useState("");
  const open = (kind: EntryKind) => {
    setSaved("");
    setAdding(kind);
  };

  return (
    <Card className="flex flex-col">
      <CardHeader title="Visas and permits">
        {!closed && !adding ? (
          <span className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => open("visa")} className={cn(buttonClass("secondary", "sm"), "cursor-pointer")}>
              Add visa
            </button>
            <button type="button" onClick={() => open("permit")} className={cn(buttonClass("secondary", "sm"), "cursor-pointer")}>
              Add permit
            </button>
          </span>
        ) : null}
      </CardHeader>
      {saved ? <p role="status" className="px-4 pb-3 text-[13px] font-semibold text-ok">{saved}</p> : null}
      {adding ? (
        <AddForm
          key={adding}
          kind={adding}
          passengerId={passengerId}
          onDone={(message) => {
            setAdding(null);
            setSaved(message ?? "");
          }}
        />
      ) : null}
      {rows.length ? (
        <TableWrap label="Visas and permits">
          <thead>
            <tr>
              <th scope="col" className={cn(th, "w-[24%]")}>Document</th>
              <th scope="col" className={cn(th, "w-[16%]")}>Number</th>
              <th scope="col" className={cn(th, "w-[15%]")}>Issued</th>
              <th scope="col" className={cn(th, "w-[15%]")}>Expires</th>
              <th scope="col" className={cn(th, "w-[15%]")}>Status</th>
              <th scope="col" className={th}>
                <span className="sr-only">File and actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.id} className="group">
                <th scope="row" className={rowTh}>{d.label}</th>
                <td className={cn(td, "font-mono text-[13px]")}>{d.numberMasked}</td>
                <td className={cn(td, !d.issuedOn && "text-muted")}>{d.issuedOn ? formatDate(d.issuedOn) : "Not given"}</td>
                <td className={td}>{formatDate(d.expiresOn)}</td>
                <td className={td}>
                  <Chip tone={STATUS[d.status][0]}>{STATUS[d.status][1]}</Chip>
                </td>
                <td className={cn(td, "text-right whitespace-nowrap")}>
                  <span className="inline-flex items-center gap-2">
                    {d.hasFile ? (
                      <a href={`/documents/${d.id}/file`} target="_blank" rel="noopener noreferrer" className="text-[13px] font-semibold" aria-label={`Open the ${d.label} file (opens in a new tab)`}>
                        Open file
                      </a>
                    ) : (
                      <span className="text-[13px] text-muted">No file</span>
                    )}
                    {canDelete ? <DeleteEntryButton entryId={d.id} passengerId={passengerId} label={d.label} /> : null}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : adding ? null : (
        <p className="px-4 pb-5 text-center text-muted">No visas or permits on file yet.</p>
      )}
    </Card>
  );
}

// The form for one visa or one permit.
function AddForm({ kind, passengerId, onDone }: { kind: EntryKind; passengerId: string; onDone: (saved?: string) => void }) {
  const [state, action, saving] = useActionState<AccountFormState, FormData>(async (previous, form) => {
    const result = await addEntryDocument(passengerId, previous, form);
    if (result.saved) onDone(result.saved);
    return result;
  }, {});
  const error = (name: string) => state.fields?.[name];

  return (
    <form action={action} noValidate className="mx-4 mb-4 flex flex-col gap-3.5 rounded-lg border border-line bg-page p-4">
      <h3 className="text-sm font-semibold">{kind === "visa" ? "Add visa" : "Add permit"}</h3>
      <input type="hidden" name="kind" value={kind} />
      <FormMessage state={state} />
      <div className="grid gap-3.5 [grid-template-columns:repeat(auto-fit,minmax(min(200px,100%),1fr))]">
        {kind === "visa" ? (
          <Field label="Country" name="country" state={state} required maxLength={60} placeholder="Ghana" autoComplete="off" hint="The country the visa is for." />
        ) : (
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink">
            Permit type
            <select name="permitType" defaultValue={state.values?.permitType || "work"} aria-invalid={error("permitType") ? true : undefined} className={inputClass}>
              {Object.entries(PERMIT_LABEL).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            {error("permitType") ? <span className="text-xs font-medium text-bad">{error("permitType")}</span> : null}
          </label>
        )}
        <Field label={kind === "visa" ? "Visa number" : "Permit number"} name="documentNumber" state={state} required maxLength={36} autoComplete="off" />
        <Field label="Date of issue (optional)" name="issuedOn" type="date" state={state} />
        <Field label="Date of expiry" name="expiresOn" type="date" state={state} required />
      </div>
      <label className="flex flex-col gap-1.5 text-[13px] font-semibold text-ink">
        File (optional)
        <input type="file" name="file" accept=".jpg,.jpeg,.png,.pdf" className="text-sm font-normal text-body file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-lg file:border file:border-field file:bg-white file:px-3.5 file:text-sm file:font-semibold" />
        <span className={cn("text-xs", error("file") ? "font-medium text-bad" : "font-normal text-muted")}>{error("file") ?? "JPG, PNG or PDF, up to 10 MB."}</span>
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => onDone()} className={cancelButtonClass}>
          Cancel
        </button>
        <button type="submit" disabled={saving} className={saveButtonClass}>
          {saving ? "Saving…" : kind === "visa" ? "Save visa" : "Save permit"}
        </button>
      </div>
    </form>
  );
}
