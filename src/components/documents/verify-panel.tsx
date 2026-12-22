"use client";

import { useMemo, useState } from "react";
import { inputClass } from "@/components/accounts/account-ui";
import { Card, Chip, buttonClass, type Tone } from "@/components/ui/primitives";
import { SEX_LABEL } from "@/domain/accounts";
import { DOCUMENT_TYPE_LABEL } from "@/domain/documents";
import { DOCUMENT_FIELDS, type Confidence, type DocumentField } from "@/domain/mrz";
import { addMonths, toDateOnly } from "@/domain/readiness";
import type { DocumentType } from "@/domain/types";
import { cn, formatDate } from "@/lib/format";
import type { IntakePerson } from "@/data/document-views";

/** One field on the verify screen. "typed" means staff typed or changed it themselves. */
export interface FieldState {
  value: string;
  confidence: Confidence | "typed";
  confirmed: boolean;
  note?: string;
}
export type Fields = Record<DocumentField, FieldState>;

// Labels and input types, in screen order.
const FIELD: Record<DocumentField, { label: string; type: "text" | "date" | "sex"; optional?: boolean }> = {
  fullName: { label: "Full name (as on document)", type: "text" },
  documentNumber: { label: "Document number", type: "text" },
  nationality: { label: "Nationality", type: "text" },
  dateOfBirth: { label: "Date of birth", type: "date" },
  sex: { label: "Sex", type: "sex" },
  issuedOn: { label: "Date of issue (optional)", type: "date", optional: true },
  expiresOn: { label: "Expiry date", type: "date" },
};

// Chip on each field: how sure the system is about its value.
const CHIP: Record<FieldState["confidence"], [Tone, string]> = {
  read: ["ok", "Read"],
  uncertain: ["warn", "Uncertain"],
  not_read: ["na", "Not read"],
  typed: ["ok", "Entered by you"],
};

/** True when the field still needs something from staff before saving. */
export function needsWork(key: DocumentField, f: FieldState) {
  if (FIELD[key].optional) return false;
  if (!f.value.trim()) return true;
  return f.confidence === "uncertain" && !f.confirmed;
}

// Letters only, word order ignored: "Owusu-Ansah Abena" equals "ABENA OWUSU ANSAH".
const nameKey = (s: string) => s.toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");

// "9 years 10 months", for the expiry note.
function timeLeft(from: Date, to: Date) {
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  if (to.getUTCDate() < from.getUTCDate()) months -= 1;
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y ? `${y} year${y === 1 ? "" : "s"}` : "", m ? `${m} month${m === 1 ? "" : "s"}` : ""].filter(Boolean).join(" ") || "less than a month";
}

/** The original file beside the form, with zoom. PDFs are shown in the browser's own viewer. */
function Original({ files }: { files: File[] }) {
  const [zoom, setZoom] = useState(100);
  // Temporary local addresses for the files, so the browser can show them. They point at memory on
  // this computer only and are freed when the page is left.
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);

  return (
    <Card aria-label="Original document" className="flex flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="mr-auto text-base font-semibold">Original document</h2>
        <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(50, z - 25))} className={cn(buttonClass("secondary"), "min-h-8 cursor-pointer px-2.5")}>
          −
        </button>
        <span className="w-12 text-center text-[13px]">{zoom}%</span>
        <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(300, z + 25))} className={cn(buttonClass("secondary"), "min-h-8 cursor-pointer px-2.5")}>
          +
        </button>
      </div>
      <div className="flex max-h-[640px] flex-col gap-3 overflow-auto bg-page p-3">
        {urls.map((url, i) =>
          files[i]?.type === "application/pdf" ? (
            <object key={url} data={url} type="application/pdf" aria-label={files[i].name} className="h-[600px] w-full rounded-md bg-white">
              <p className="p-4 text-[13px] text-muted">This browser cannot show PDFs here. Open the file from your computer to compare.</p>
            </object>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- a local file preview, not a site image
            <img key={url} src={url} alt={`Uploaded file: ${files[i]?.name}`} style={{ width: `${zoom}%`, maxWidth: "none" }} className="rounded-md bg-white" />
          ),
        )}
      </div>
    </Card>
  );
}

/** Step 4: the details read from the document, for staff to check against the original and save. */
export function VerifyPanel({
  documentType,
  files,
  fields,
  setField,
  person,
  summary,
  serverErrors,
  serverError,
  pending,
  onSave,
  onRetry,
  onCancel,
}: {
  documentType: DocumentType;
  files: File[];
  fields: Fields;
  setField: (key: DocumentField, next: Partial<FieldState>) => void;
  person?: IntakePerson & { kind: "client" | "customer" };
  summary: string;
  serverErrors?: Record<string, string>;
  serverError?: string;
  pending: boolean;
  onSave: (checked: boolean) => void;
  onRetry?: () => void;
  onCancel: () => void;
}) {
  const [checked, setChecked] = useState(false);
  const left = DOCUMENT_FIELDS.filter((k) => needsWork(k, fields[k])).length;
  const canSave = checked && left === 0 && !pending;

  // Notes that compare the document with today and with the person's profile.
  const notes = useMemo(() => {
    const today = toDateOnly(new Date().toISOString());
    const out: Partial<Record<DocumentField, { tone: "info" | "warn" | "bad"; text: string }>> = {};
    const exp = fields.expiresOn.value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(exp)) {
      const expiry = toDateOnly(exp);
      if (expiry < today) out.expiresOn = { tone: "bad", text: `Expired on ${formatDate(exp)}. It can be saved for the record, but it cannot be used to travel.` };
      else if (expiry < addMonths(today, 6)) out.expiresOn = { tone: "warn", text: `Valid for ${timeLeft(today, expiry)}. Many countries need 6 months left at entry.` };
      else out.expiresOn = { tone: "info", text: `Valid for ${timeLeft(today, expiry)}.` };
    }
    if (person?.dateOfBirth && fields.dateOfBirth.value && person.dateOfBirth !== fields.dateOfBirth.value) {
      out.dateOfBirth = { tone: "bad", text: `The profile says ${formatDate(person.dateOfBirth)}. Check you chose the right person: a different date cannot be saved.` };
    }
    if (person?.name && fields.fullName.value && nameKey(person.name) !== nameKey(fields.fullName.value)) {
      out.fullName = { tone: "warn", text: `The profile name is ${person.name}. Tickets must use the name exactly as on the document.` };
    } else if (fields.fullName.confidence === "read") {
      out.fullName = { tone: "info", text: "The code has no hyphens or accents. Add them if the page shows them." };
    }
    return out;
  }, [fields.expiresOn.value, fields.dateOfBirth.value, fields.fullName.value, fields.fullName.confidence, person]);

  const blockReason = left ? (left === 1 ? "Complete 1 highlighted field to save." : `Complete ${left} highlighted fields to save.`) : "Tick the review box to save.";
  const statusTone = left ? "warn" : "ok";

  return (
    <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr))]">
      <Original files={files} />
      <Card aria-label="Extracted details" className="flex flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <h2 className="mr-auto text-base font-semibold">{DOCUMENT_TYPE_LABEL[documentType]} details</h2>
          <Chip tone={statusTone}>{left ? (left === 1 ? "1 field to resolve" : `${left} fields to resolve`) : "All fields complete"}</Chip>
        </div>
        <form
          noValidate
          className="flex flex-col gap-4 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave) onSave(checked);
          }}
        >
          <p className="text-[13px] text-muted">{summary}</p>
          {serverError ? (
            <p role="alert" className="rounded-lg bg-bad-bg px-3.5 py-2.5 text-[13px] text-bad-ink">
              {serverError}
            </p>
          ) : null}

          {DOCUMENT_FIELDS.map((key) => {
            const f = fields[key];
            const meta = FIELD[key];
            const work = needsWork(key, f);
            const error = serverErrors?.[key];
            const note = notes[key];
            const [tone, chip] = f.confidence === "not_read" && meta.optional ? (["na", "Type from page"] as [Tone, string]) : CHIP[f.confidence];
            const id = `fld-${key}`;
            const describedBy = [error ? `${id}-error` : "", note ? `${id}-note` : ""].filter(Boolean).join(" ") || undefined;
            const common = {
              id,
              name: key,
              value: f.value,
              "aria-invalid": error || (work && f.confidence !== "uncertain") ? true : undefined,
              "aria-describedby": describedBy,
              className: cn(inputClass, work && "border-warn-line bg-warn-bg/40"),
            };
            return (
              <div key={key} className={cn("flex flex-col gap-1.5", f.confidence === "uncertain" && "rounded-lg bg-warn-bg/50 p-2.5")}>
                <span className="flex items-center justify-between gap-2">
                  <label htmlFor={id} className="text-[13px] font-semibold text-ink">
                    {meta.label}
                  </label>
                  <Chip tone={f.confidence === "uncertain" && f.confirmed ? "ok" : tone}>{f.confidence === "uncertain" && f.confirmed ? "Checked" : chip}</Chip>
                </span>
                {meta.type === "sex" ? (
                  <select {...common} onChange={(e) => setField(key, { value: e.target.value, confidence: "typed" })}>
                    <option value="">Choose…</option>
                    {(["F", "M", "X"] as const).map((s) => (
                      <option key={s} value={s}>
                        {s}: {SEX_LABEL[s]}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...common}
                    type={meta.type}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => setField(key, { value: meta.type === "text" && key !== "nationality" ? e.target.value.toUpperCase() : e.target.value, confidence: "typed" })}
                  />
                )}
                {f.confidence === "uncertain" ? (
                  <>
                    <span className="text-xs text-warn">{f.note ?? "This value failed its check digit, so a character may be misread (for example the letter O and the number 0). Compare it with the document."}</span>
                    <label className="flex items-center gap-2 text-[13px]">
                      <input type="checkbox" checked={f.confirmed} onChange={(e) => setField(key, { confirmed: e.target.checked })} className="size-4 accent-action" />
                      I checked this against the document
                    </label>
                  </>
                ) : null}
                {note ? (
                  <span id={`${id}-note`} className={cn("text-xs", note.tone === "bad" ? "text-bad" : note.tone === "warn" ? "text-warn" : "text-info")}>
                    {note.text}
                  </span>
                ) : null}
                {error ? (
                  <span id={`${id}-error`} className="text-xs font-medium text-bad">
                    {error}
                  </span>
                ) : null}
              </div>
            );
          })}

          <label className={cn("flex gap-3 rounded-lg border p-3.5", checked ? "border-action bg-info-bg/40" : "border-field")}>
            <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 size-4 flex-none accent-action" />
            <span className="text-[13px]">
              <b>I have compared every field with the original document.</b>{" "}
              <span className="text-muted">Automatic reading does not replace checking by a person. This document will be saved as verified under your name.</span>
            </span>
          </label>
          {serverErrors?.checked ? <span className="text-xs font-medium text-bad">{serverErrors.checked}</span> : null}

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line-soft pt-4">
            {!canSave && !pending ? (
              <span id="save-hint" className="mr-auto text-[13px] text-muted">
                {blockReason}
              </span>
            ) : null}
            <button type="button" onClick={onCancel} className={cn(buttonClass("secondary"), "cursor-pointer")}>
              Cancel
            </button>
            {onRetry ? (
              <button type="button" onClick={onRetry} className={cn(buttonClass("secondary"), "cursor-pointer")}>
                Read again
              </button>
            ) : null}
            <button type="submit" disabled={!canSave} aria-describedby={!canSave ? "save-hint" : undefined} className={cn(buttonClass("primary"), "cursor-pointer disabled:cursor-not-allowed disabled:opacity-45")}>
              {pending ? "Saving…" : "Confirm and save"}
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
