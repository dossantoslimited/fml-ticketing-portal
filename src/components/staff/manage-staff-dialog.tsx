"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { cancelButtonClass, saveButtonClass } from "@/components/accounts/account-ui";
import { buttonClass } from "@/components/ui/primitives";
import type { StaffRow } from "@/data/staff-views";
import { ROLE_LABEL, type StaffRole } from "@/domain/auth-policy";
import { ROLE_DESCRIPTION, STAFF_ROLES } from "@/domain/staff";
import { cn } from "@/lib/format";
import { changeStaffRole, resetStaffVerification, sendStaffPasswordReset, setStaffActive } from "@/server/staff/actions";
import type { StaffFormState } from "@/server/staff/form-state";
import { ResultMessage } from "./result-message";

/** "Manage" window for one staff member: role, password reset, verification reset, deactivate. */
export function ManageStaffDialog({ person, activeAdmins, onClose }: { person: StaffRow; activeAdmins: number; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [roleDraft, setRoleDraft] = useState<StaffRole>(person.role);
  const [roleState, roleAction, savingRole] = useActionState<StaffFormState, FormData>(changeStaffRole.bind(null, person.id), {});
  const [result, setResult] = useState<StaffFormState>({});
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [pending, startTransition] = useTransition();

  // Open as a modal: focus moves inside, the page behind is inert and Escape closes it.
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const run = (action: () => Promise<StaffFormState>) =>
    startTransition(async () => {
      const r = await action();
      setResult(r);
      setConfirmDeactivate(false);
    });

  const deactivated = person.status === "deactivated";
  const onlyAdmin = person.role === "staff_admin" && !deactivated && activeAdmins <= 1;
  const message = result.error || result.saved ? result : roleState;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="manage-title"
      onCancel={onClose}
      onClose={onClose}
      className="m-auto mt-[80px] w-[calc(100%-40px)] max-w-[540px] rounded-lg border border-line bg-white p-6 text-body shadow-[0_20px_50px_rgba(0,0,0,.25)] backdrop:bg-[rgba(14,26,43,.45)]"
    >
      {confirmDeactivate ? (
        <div className="flex flex-col gap-3.5">
          <h2 id="manage-title" className="text-xl font-semibold">
            Deactivate {person.name}’s account?
          </h2>
          <p className="leading-normal">{person.name} can no longer sign in. Records they created are kept and still show their name.</p>
          <p className="text-[13px] text-muted">A Staff Admin or IT can reactivate the account later. The change is recorded in the activity log.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmDeactivate(false)} className={cancelButtonClass}>
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => setStaffActive(person.id, false))}
              className={cn(saveButtonClass, "border-bad bg-bad hover:border-bad-ink hover:bg-bad-ink")}
            >
              {pending ? "Deactivating…" : "Deactivate account"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-0.5">
            <h2 id="manage-title" className="text-xl font-semibold">
              Manage {person.name}
            </h2>
            <span className="text-[13px] text-muted">{person.email}</span>
          </div>

          <ResultMessage state={message} />

          {/* Role */}
          <form action={roleAction} className="flex flex-col gap-2">
            <fieldset className="flex flex-col gap-2" disabled={person.isMe || deactivated}>
              <legend className="mb-1 text-[13px] font-semibold text-ink">Role</legend>
              {STAFF_ROLES.map((r) => (
                <label key={r} className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-line px-3 py-2.5 has-[:checked]:border-action has-[:checked]:bg-info-bg">
                  <input type="radio" name="role" value={r} checked={roleDraft === r} onChange={() => setRoleDraft(r)} className="mt-1 accent-action" />
                  <span className="flex flex-col">
                    <b className="text-sm">{ROLE_LABEL[r]}</b>
                    <span className="text-xs text-muted">{ROLE_DESCRIPTION[r]}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {person.isMe ? <p className="text-xs text-muted">You cannot change your own role.</p> : null}
            {onlyAdmin && !person.isMe ? <p className="text-xs text-muted">This is the only Staff Admin. Make someone else Staff Admin before changing this role.</p> : null}
            {roleDraft !== person.role ? (
              <button type="submit" disabled={savingRole} className={cn(saveButtonClass, "self-start")}>
                {savingRole ? "Changing…" : "Change role"}
              </button>
            ) : null}
          </form>

          {/* Account actions */}
          <div className="flex flex-col divide-y divide-line-soft rounded-lg border border-line">
            {!deactivated ? (
              <>
                <ActionRow title="Reset password" detail="Sends a single-use reset link to their work email.">
                  <button type="button" disabled={pending} onClick={() => run(() => sendStaffPasswordReset(person.id))} className={actionButton}>
                    Send link
                  </button>
                </ActionRow>
                {!person.isMe ? (
                  <ActionRow title="Reset verification" detail="For a lost phone. They set up Microsoft Authenticator again at their next sign-in.">
                    <button type="button" disabled={pending} onClick={() => run(() => resetStaffVerification(person.id))} className={actionButton}>
                      Reset
                    </button>
                  </ActionRow>
                ) : null}
                {!person.isMe ? (
                  <ActionRow title="Deactivate account" detail="They can no longer sign in. Their records are kept.">
                    <button type="button" disabled={pending || onlyAdmin} onClick={() => setConfirmDeactivate(true)} className={cn(actionButton, "border-bad-line text-bad")}>
                      Deactivate
                    </button>
                  </ActionRow>
                ) : null}
              </>
            ) : (
              <ActionRow title="Reactivate account" detail="They can sign in again with their existing password and authenticator.">
                <button type="button" disabled={pending} onClick={() => run(() => setStaffActive(person.id, true))} className={actionButton}>
                  Reactivate
                </button>
              </ActionRow>
            )}
          </div>

          <div className="flex justify-end">
            <button type="button" onClick={onClose} className={cancelButtonClass}>
              Close
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}

const actionButton = cn(buttonClass("secondary", "sm"), "cursor-pointer disabled:cursor-not-allowed disabled:opacity-50");

function ActionRow({ title, detail, children }: { title: string; detail: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
      <span className="flex min-w-[200px] flex-1 flex-col">
        <b className="text-sm">{title}</b>
        <span className="text-xs text-muted">{detail}</span>
      </span>
      {children}
    </div>
  );
}
