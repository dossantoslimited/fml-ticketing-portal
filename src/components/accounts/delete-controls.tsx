"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/primitives";
import { cn } from "@/lib/format";
import { deleteDocument, deletePassenger, reopenPassenger } from "@/server/documents/delete-actions";
import { deleteEntryDocument } from "@/server/documents/entry-actions";
import type { AccountFormState } from "@/server/accounts/form-state";
import { FormMessage, cancelButtonClass, saveButtonClass } from "./account-ui";

// Bin icon, used for every delete button.
function BinIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" />
    </svg>
  );
}

const dangerButton = cn(saveButtonClass, "border-bad bg-bad hover:border-bad-ink hover:bg-bad-ink");

// A confirmation window. Escape or Cancel closes it.
function ConfirmDialog({ title, children, confirmLabel, onConfirm, onClose }: { title: string; children: ReactNode; confirmLabel: string; onConfirm: () => Promise<AccountFormState>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [state, setState] = useState<AccountFormState>({});
  const [pending, start] = useTransition();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="confirm-title"
      onCancel={onClose}
      onClose={onClose}
      className="m-auto mt-[120px] w-[calc(100%-40px)] max-w-[480px] rounded-lg border border-line bg-white p-6 text-body shadow-[0_20px_50px_rgba(0,0,0,.25)] backdrop:bg-[rgba(14,26,43,.45)]"
    >
      <div className="flex flex-col gap-3.5">
        <h2 id="confirm-title" className="text-xl font-semibold">
          {title}
        </h2>
        {children}
        <FormMessage state={state} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={cancelButtonClass}>
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await onConfirm();
                if (result.saved) onClose();
                else setState(result);
              })
            }
            className={dangerButton}
          >
            {pending ? "Deleting…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** Bin button on a document row (Staff Admin and Staff). */
export function DeleteDocumentButton({ documentId, passengerId, label }: { documentId: string; passengerId: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Delete ${label}`} title="Delete" className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-bad hover:bg-bad-bg">
        <BinIcon />
      </button>
      {open ? (
        <ConfirmDialog title={`Delete this ${label}?`} confirmLabel="Delete document" onConfirm={() => deleteDocument(documentId, passengerId)} onClose={() => setOpen(false)}>
          <p className="leading-normal">The document record and its stored file are deleted permanently. Use this for an upload made by mistake or for the wrong person.</p>
          <p className="text-[13px] text-muted">If it replaced an older document, the older one becomes current again. The deletion is recorded in the activity log.</p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}

/** Bin button on a visa or permit row. */
export function DeleteEntryButton({ entryId, passengerId, label }: { entryId: string; passengerId: string; label: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Delete ${label}`} title="Delete" className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-bad hover:bg-bad-bg">
        <BinIcon />
      </button>
      {open ? (
        <ConfirmDialog title={`Delete this record: ${label}?`} confirmLabel="Delete" onConfirm={() => deleteEntryDocument(entryId, passengerId)} onClose={() => setOpen(false)}>
          <p className="leading-normal">The record and its file, if it has one, are deleted permanently. Use this for one added by mistake. After a renewal, add the new one and keep the old.</p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}

/** "Delete" button in the profile header (Staff Admin and Staff). */
export function DeletePassengerButton({ passengerId, name, documents, trips, backTo }: { passengerId: string; name: string; documents: number; trips: number; backTo: string }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(buttonClass("secondary"), "cursor-pointer gap-2 border-bad-line text-bad hover:border-bad hover:text-bad")}>
        <BinIcon />
        Delete
      </button>
      {open ? (
        <ConfirmDialog
          title={`Delete ${name}?`}
          confirmLabel="Delete permanently"
          onConfirm={async () => (typed.trim().toUpperCase() === "DELETE" ? deletePassenger(passengerId, backTo) : { error: "Type DELETE to confirm." })}
          onClose={() => {
            setOpen(false);
            setTyped("");
          }}
        >
          <p className="leading-normal">
            This permanently deletes the profile, {plural(documents, "document")} with their files, any visas and permits, and {plural(trips, "trip")}. It cannot be undone.
          </p>
          <p className="text-[13px] text-muted">If the person has only left the company or stopped travelling, close the profile instead: it keeps the history.</p>
          <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
            Type DELETE to confirm
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="min-h-10 rounded-lg border border-field px-3 text-sm" />
          </label>
        </ConfirmDialog>
      ) : null}
    </>
  );
}

/** "Reopen profile" button on a closed profile (Staff Admin only). */
export function ReopenButton({ passengerId }: { passengerId: string }) {
  const [state, setState] = useState<AccountFormState>({});
  const [pending, start] = useTransition();
  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setState(await reopenPassenger(passengerId));
          })
        }
        className={cn(buttonClass("secondary"), "cursor-pointer disabled:opacity-60")}
      >
        {pending ? "Reopening…" : "Reopen profile"}
      </button>
      {state.error ? (
        <span role="alert" className="text-xs font-medium text-bad">
          {state.error}
        </span>
      ) : null}
    </span>
  );
}
