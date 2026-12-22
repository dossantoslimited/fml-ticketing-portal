"use client";

import { useState, useTransition } from "react";
import { Chip, TableWrap, buttonClass, rowTh, td, th, type Tone } from "@/components/ui/primitives";
import type { StaffRow } from "@/data/staff-views";
import { ROLE_LABEL } from "@/domain/auth-policy";
import { STAFF_STATUS_LABEL, type StaffStatus } from "@/domain/staff";
import { cn, formatDateTime, formatTime } from "@/lib/format";
import { unlockStaff } from "@/server/staff/actions";
import type { StaffFormState } from "@/server/staff/form-state";
import { ManageStaffDialog } from "./manage-staff-dialog";
import { ResultMessage } from "./result-message";

const STATUS_TONE: Record<StaffStatus, Tone> = { active: "ok", locked: "bad", deactivated: "na", invited: "info" };

/** The staff accounts table, with Unlock on locked rows and a Manage window for each person. */
export function StaffTable({ rows, activeAdmins }: { rows: StaffRow[]; activeAdmins: number }) {
  const [managing, setManaging] = useState<string | null>(null);
  const [result, setResult] = useState<StaffFormState>({});
  const [pending, startTransition] = useTransition();
  const person = rows.find((r) => r.id === managing);

  const unlock = (id: string) =>
    startTransition(async () => {
      setResult(await unlockStaff(id));
    });

  return (
    <>
      <ResultMessage state={result} />
      <TableWrap label="Staff accounts">
        <thead>
          <tr>
            <th scope="col" className={th}>Name</th>
            <th scope="col" className={th}>Role</th>
            <th scope="col" className={th}>Status</th>
            <th scope="col" className={th}>Last sign-in</th>
            <th scope="col" className={th}>
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((u) => (
            <tr key={u.id} className="group">
              <th scope="row" className={rowTh}>
                <span className="flex flex-col">
                  <span>
                    {u.name}
                    {u.isMe ? <span className="ml-1.5 text-xs font-normal text-muted">(you)</span> : null}
                  </span>
                  <span className="text-xs font-normal text-muted">{u.email}</span>
                </span>
              </th>
              <td className={td}>{ROLE_LABEL[u.role]}</td>
              <td className={td}>
                <span className="flex flex-wrap items-center gap-2">
                  <Chip tone={STATUS_TONE[u.status]}>
                    {u.status === "locked" && u.lockedUntil ? `Locked until ${formatTime(u.lockedUntil)}` : STAFF_STATUS_LABEL[u.status]}
                  </Chip>
                  {u.status === "locked" ? (
                    <button type="button" disabled={pending} onClick={() => unlock(u.id)} className={cn(buttonClass("secondary", "sm"), "cursor-pointer disabled:opacity-60")}>
                      Unlock
                    </button>
                  ) : null}
                </span>
              </td>
              <td className={cn(td, "text-[13px] text-muted")}>{u.lastSignIn ? formatDateTime(u.lastSignIn) : "Never"}</td>
              <td className={cn(td, "text-right")}>
                <button
                  type="button"
                  aria-label={`Manage ${u.name}`}
                  onClick={() => {
                    setResult({});
                    setManaging(u.id);
                  }}
                  className={cn(buttonClass("secondary", "sm"), "cursor-pointer")}
                >
                  Manage
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      {person ? <ManageStaffDialog key={person.id} person={person} activeAdmins={activeAdmins} onClose={() => setManaging(null)} /> : null}
    </>
  );
}
