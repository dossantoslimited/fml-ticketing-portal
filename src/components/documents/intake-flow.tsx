"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useMemo, useState } from "react";
import { Card, buttonClass } from "@/components/ui/primitives";
import type { IntakeChoices } from "@/data/document-views";
import { DOCUMENT_TYPE_LABEL } from "@/domain/documents";
import { BEST_SCORE, DOCUMENT_FIELDS, readMrz, readingScore, type DocumentField, type MrzReading } from "@/domain/mrz";
import { toDateOnly } from "@/domain/readiness";
import type { DocumentType } from "@/domain/types";
import { fileProblem } from "@/domain/upload-rules";
import { cn } from "@/lib/format";
import { saveDocument } from "@/server/documents/actions";
import { FileSlot } from "./file-slot";
import { IntakeSteps } from "./intake-steps";
import { PersonStep, type ChosenPerson } from "./person-step";
import { VerifyPanel, type FieldState, type Fields } from "./verify-panel";

type Stage = "upload" | "reading" | "failed" | "verify";
// One file per document: a Ghana Card arrives as one file holding both sides.
type Slot = "file";

// Every field empty and waiting to be typed.
const emptyFields = (): Fields => Object.fromEntries(DOCUMENT_FIELDS.map((k) => [k, { value: "", confidence: "not_read", confirmed: false }])) as Fields;

/**
 * Adding a passport or Ghana Card: choose the person, upload the file, read it in this browser,
 * check every field against the original, then save. Nothing is stored until the last step.
 */
export function IntakeFlow({ choices, initial, cancelHref }: { choices: IntakeChoices; initial: ChosenPerson | null; cancelHref: string }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<ChosenPerson | null>(initial);
  const [documentType, setDocumentType] = useState<DocumentType>("passport");
  const [files, setFiles] = useState<Partial<Record<Slot, File>>>({});
  const [stage, setStage] = useState<Stage>("upload");
  const [progress, setProgress] = useState(0);
  const [failure, setFailure] = useState<string>("");
  const [fields, setFields] = useState<Fields>(emptyFields);
  const [capture, setCapture] = useState<"read" | "partial" | "manual">("manual");
  const [summary, setSummary] = useState("");
  const [state, dispatch, pending] = useActionState(saveDocument, {});

  const slots: { slot: Slot; label: string; hint: string }[] =
    documentType === "passport"
      ? [{ slot: "file", label: "Passport photo page", hint: "Drag the photo page here, or browse to select it" }]
      : [{ slot: "file", label: "Ghana Card, front and back", hint: "Drag the file with both sides here, or browse" }];
  // Kept stable between renders so the preview does not reload on every keystroke.
  const chosenFiles = useMemo(() => [files.file].filter((f): f is File => Boolean(f)), [files]);
  const filesReady = chosenFiles.length === slots.length && chosenFiles.every((f) => !fileProblem(f.name, f.size));
  // The file with the machine-readable lines. For a Ghana Card the reader looks for the back
  // on every page of a PDF, or anywhere on a photo showing both sides.
  const codeFile = files.file;

  const currentStep = !chosen ? 0 : stage === "upload" ? 1 : stage === "verify" ? 3 : 2;

  // Fields the reader could not fill, taken from the person's profile for staff to check.
  function fromProfile(fields: Fields): Fields {
    const p = chosen?.person;
    if (!p) return fields;
    const known: Partial<Record<DocumentField, string | undefined>> = { fullName: p.name.toUpperCase(), dateOfBirth: p.dateOfBirth, sex: p.sex, nationality: p.nationality };
    const next = { ...fields };
    for (const [key, value] of Object.entries(known) as [DocumentField, string | undefined][]) {
      if (value && !next[key].value) next[key] = { value, confidence: "uncertain", confirmed: false, note: "Taken from the profile, because it could not be read. Check it against the document." };
    }
    return next;
  }

  // Shows the verify form, filled from a reading or empty for typing.
  function startVerify(reading: MrzReading | null, why?: string) {
    if (!reading) {
      setFields(fromProfile(emptyFields()));
      setCapture("manual");
      setSummary(why ?? "Type each field exactly as printed on the document, then check them against the original.");
    } else {
      const next = Object.fromEntries(DOCUMENT_FIELDS.map((k) => [k, { ...reading.fields[k], confirmed: false }])) as Fields;
      setFields(fromProfile(next));
      const complete = DOCUMENT_FIELDS.every((k) => k === "issuedOn" || reading.fields[k].confidence === "read");
      setCapture(complete ? "read" : "partial");
      setSummary(
        complete
          ? "All fields were read and passed their checks. Compare each one with the original document before saving."
          : "Readable fields have been filled in. Highlighted fields are missing or uncertain: complete them from the document on the left.",
      );
    }
    setStage("verify");
  }

  // Reads the code lines in this browser. The reading engine downloads the first time only.
  async function read() {
    if (!codeFile || !filesReady) return;
    setStage("reading");
    setProgress(0);
    try {
      const { readDocumentText } = await import("@/lib/ocr/read-document");
      const today = toDateOnly(new Date().toISOString());
      // The profile name lets a misread name be recognised; see readMrz.
      const profileName = chosen?.person?.name;
      const text = await readDocumentText(codeFile, (t) => readingScore(readMrz(t, today, profileName)), BEST_SCORE, setProgress);
      const reading = readMrz(text, today, profileName);
      if (!reading) {
        setFailure("The machine-readable lines could not be read. Glare, blur or a cut-off edge are the usual causes.");
        setStage("failed");
      } else if (reading.documentType !== documentType) {
        setFailure(`This file looks like a ${DOCUMENT_TYPE_LABEL[reading.documentType]}, not a ${DOCUMENT_TYPE_LABEL[documentType]}. Choose the right type, or upload the right file.`);
        setStage("failed");
      } else {
        startVerify(reading);
      }
    } catch {
      setFailure("The file could not be opened or read. A PDF may be password-protected or damaged. You can still type the details.");
      setStage("failed");
    }
  }

  function setField(key: DocumentField, next: Partial<FieldState>) {
    setFields((all) => ({ ...all, [key]: { ...all[key], ...next } }));
  }

  // Sends the files and checked details to the server.
  function save(checked: boolean) {
    if (!chosen) return;
    const form = new FormData();
    form.set("passengerId", chosen.passengerId);
    form.set("accountKind", chosen.kind);
    if (chosen.phone) form.set("phone", chosen.phone);
    form.set("documentType", documentType);
    for (const { slot } of slots) if (files[slot]) form.set(slot, files[slot]);
    for (const k of DOCUMENT_FIELDS) form.set(k, fields[k].value);
    form.set("capture", capture);
    form.set("checked", checked ? "yes" : "no");
    startTransition(() => dispatch(form));
  }

  const backToUpload = () => setStage("upload");

  return (
    <>
      <IntakeSteps current={currentStep} />
      <PersonStep
        choices={choices}
        chosen={chosen}
        onChoose={(p) => {
          setChosen(p);
          if (!p) setStage("upload");
        }}
      />

      {stage === "upload" || stage === "reading" ? (
        <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr))]">
          <Card aria-label="Document type" className="flex flex-col gap-3.5 p-5">
            <h2 className="text-lg font-semibold">2. Document</h2>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-[13px] font-semibold text-ink">Document type</legend>
              <div className="flex flex-wrap gap-2">
                {(["passport", "ghana_card"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={documentType === t}
                    disabled={stage === "reading"}
                    onClick={() => {
                      setDocumentType(t);
                      setFiles({});
                    }}
                    className={cn(
                      "min-h-10 cursor-pointer rounded-lg border px-4 text-sm font-semibold",
                      documentType === t ? "border-action bg-info-bg text-action" : "border-field bg-white text-body hover:border-action",
                    )}
                  >
                    {DOCUMENT_TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
            </fieldset>
            <p className="text-[13px] text-muted">
              {documentType === "passport"
                ? "Upload the photo page only. Both machine-readable lines at the bottom must be visible."
                : "Upload one file with both sides: a PDF with the front and back (on one page or two), or one photo showing both sides."}
            </p>
            <p className="rounded-lg bg-page px-3 py-2.5 text-xs text-muted">The document is read on this computer. Nothing is stored until you check the details and save.</p>
          </Card>

          <Card aria-label="Files" className="flex flex-col gap-4 p-5 lg:col-span-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">File</h2>
              <span className="text-[13px] text-muted">JPG, PNG or PDF, up to 10 MB</span>
            </div>
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr))]">
              {slots.map((s) => (
                <FileSlot key={s.slot} label={s.label} hint={s.hint} file={files[s.slot]} onFile={(f) => setFiles((all) => ({ ...all, [s.slot]: f }))} />
              ))}
            </div>

            {stage === "reading" ? (
              <div role="status" className="flex flex-col gap-2">
                <div className="h-2 overflow-hidden rounded-full bg-line-soft">
                  <div className="h-full rounded-full bg-action transition-[width]" style={{ width: `${Math.max(5, Math.round(progress * 100))}%` }} />
                </div>
                <span className="text-[13px] text-muted">Reading the document… The first time takes a little longer while the reader loads.</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line-soft pt-4">
              <span className="mr-auto text-[13px] text-muted">
                {!chosen
                  ? "Choose who this document is for in step 1 to continue."
                  : filesReady
                    ? "Files are kept private and are not added to the record until verified."
                    : documentType === "passport"
                      ? "Upload the photo page to continue."
                      : "Upload both sides of the card to continue."}
              </span>
              <button type="button" onClick={() => router.push(cancelHref)} className={cn(buttonClass("secondary"), "cursor-pointer")}>
                Cancel
              </button>
              <button
                type="button"
                onClick={read}
                disabled={!chosen || !filesReady || stage === "reading"}
                className={cn(buttonClass("primary"), "cursor-pointer disabled:cursor-not-allowed disabled:opacity-45")}
              >
                {stage === "reading" ? "Reading…" : "Upload and read"}
              </button>
            </div>
          </Card>
        </div>
      ) : null}

      {stage === "failed" ? (
        <Card role="alert" className="flex flex-col gap-3 border-bad-line p-5">
          <h2 className="text-lg font-semibold">The document could not be read</h2>
          <p className="text-sm">{failure}</p>
          <ul className="list-disc pl-5 text-[13px] text-muted">
            <li>Ask the sender for a new photo taken away from direct light</li>
            <li>Both machine-readable lines must be fully visible</li>
            <li>Request an uncompressed file if the image is blurred</li>
          </ul>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={backToUpload} className={cn(buttonClass("primary"), "cursor-pointer")}>
              Upload another file
            </button>
            <button
              type="button"
              onClick={() => startVerify(null, "Automatic reading failed. Type each field exactly as printed on the document, then check them against the original.")}
              className={cn(buttonClass("secondary"), "cursor-pointer")}
            >
              Enter details manually
            </button>
            <button type="button" onClick={() => router.push(cancelHref)} className={cn(buttonClass("secondary"), "cursor-pointer")}>
              Cancel
            </button>
          </div>
        </Card>
      ) : null}

      {stage === "verify" && chosen ? (
        <VerifyPanel
          documentType={documentType}
          files={chosenFiles}
          fields={fields}
          setField={setField}
          person={chosen.person ? { ...chosen.person, kind: chosen.kind } : undefined}
          summary={summary}
          serverErrors={state.fields}
          serverError={state.error}
          pending={pending}
          onSave={save}
          onRetry={capture === "manual" ? undefined : backToUpload}
          onCancel={() => router.push(cancelHref)}
        />
      ) : null}
    </>
  );
}
