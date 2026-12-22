import type { Metadata } from "next";
import { Suspense } from "react";
import { AddStaff } from "@/components/staff/add-staff-form";
import { StaffTable } from "@/components/staff/staff-table";
import { Card, Chip, PageHeader, Skeleton, TableWrap, rowTh, td, th, type Tone } from "@/components/ui/primitives";
import { listStaff } from "@/data/staff";

export const metadata: Metadata = { title: "Staff and access" };

// Settings → Staff and access. Staff Admins and IT manage staff accounts here.
export default function StaffAccessPage() {
  return (
    <>
      <PageHeader title="Staff and access" sub="Staff accounts, roles and what each role can do." />
      <Suspense fallback={<StaffSkeleton />}>
        <StaffAccounts />
      </Suspense>
      <RolesTable />
    </>
  );
}

async function StaffAccounts() {
  const { rows, activeAdmins } = await listStaff();
  return (
    <section aria-labelledby="staff-accounts" className="flex flex-col gap-3">
      {activeAdmins < 2 ? (
        <div role="alert" className="rounded-lg border border-warn-line bg-warn-bg px-4 py-3 text-[13px] text-warn">
          <strong>Only one Staff Admin.</strong> Make a second person Staff Admin, so someone can unlock accounts and reset verification when the other is away or
          locked out.
        </div>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="staff-accounts" className="text-lg font-semibold">
          Staff accounts
        </h2>
      </div>
      <AddStaff />
      <StaffTable rows={rows} activeAdmins={activeAdmins} />
      <p className="text-xs text-muted">Everyone has their own account. Shared logins are not permitted. Changes here take effect immediately.</p>
    </section>
  );
}

function StaffSkeleton() {
  return (
    <Card className="flex flex-col gap-3 p-5" aria-busy="true">
      <span className="sr-only" role="status">
        Loading staff accounts
      </span>
      {["w-2/3", "w-1/2", "w-3/4"].map((w) => (
        <Skeleton key={w} className={w} />
      ))}
    </Card>
  );
}

type Access = [string, Tone];
const FULL: Access = ["Full", "ok"];
const NONE: Access = ["No access", "na"];
const PERMISSIONS: [string, Access, Access, Access][] = [
  ["Clients, passengers and customers", FULL, FULL, ["No access", "bad"]],
  ["Documents and images", FULL, FULL, ["No access", "bad"]],
  ["Trips, imports and reminders", FULL, FULL, ["No access", "bad"]],
  ["Retention review", FULL, NONE, NONE],
  ["Activity log", NONE, NONE, ["Full, names hidden", "info"]],
  ["System health and technical logs", FULL, NONE, FULL],
  ["Staff accounts", FULL, NONE, FULL],
  ["Agency settings", FULL, NONE, NONE],
];

// What each role can do. Fixed by policy: change what a person can do by changing their role.
function RolesTable() {
  return (
    <section aria-labelledby="roles" className="flex flex-col gap-3">
      <h2 id="roles" className="text-lg font-semibold">
        Roles and permissions
      </h2>
      <TableWrap label="Roles and permissions">
        <thead>
          <tr>
            <th scope="col" className={th}>Permission</th>
            <th scope="col" className={th}>Staff Admin</th>
            <th scope="col" className={th}>Staff</th>
            <th scope="col" className={th}>IT</th>
          </tr>
        </thead>
        <tbody>
          {PERMISSIONS.map(([label, ...cells]) => (
            <tr key={label} className="group">
              <th scope="row" className={rowTh}>
                {label}
              </th>
              {cells.map(([text, tone], i) => (
                <td key={i} className={td}>
                  <Chip tone={tone}>{text}</Chip>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <p className="text-xs text-muted">Role permissions are fixed by policy. Change what a person can do by changing their role.</p>
    </section>
  );
}
