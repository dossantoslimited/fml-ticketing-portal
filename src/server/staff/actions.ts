"use server";

import { randomInt } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { ROLE_LABEL, isWorkEmail, type StaffRole } from "@/domain/auth-policy";
import { staffChangeProblem, temporaryPassword, type StaffChange } from "@/domain/staff";
import { loadStaffAccounts, type StaffAccount } from "@/data/staff";
import { requireStaff, type Staff } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env/public";
import { allowedEmailDomains } from "@/lib/env/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/server/activity-log";
import { lockKey } from "@/server/auth/lockout";
import type { StaffFormState } from "./form-state";

// Staff and access. Staff Admins and IT have the same powers here (decided 2026-12-22).
// Staff profiles can only be changed with the server's secret key, so every action first checks
// the person's role with requireStaff("staff_accounts").

const id = z.uuid();
const role = z.enum(["staff_admin", "staff", "it"]);
// Long enough to block a deactivated person until someone reactivates them (about 100 years).
const BLOCKED = "876000h";

const failed = (action: string, code?: string | number): StaffFormState => {
  console.error(`${action} failed`, { code });
  return { error: "The change could not be saved. Check your connection, then try again." };
};

// Loads the account being changed and checks the change is allowed.
async function prepare(change: StaffChange, targetId: string, newRole?: StaffRole): Promise<{ me: Staff; target: StaffAccount } | { error: string }> {
  const me = await requireStaff("staff_accounts");
  if (!id.safeParse(targetId).success) return { error: "This account could not be found." };
  const { accounts } = await loadStaffAccounts();
  const target = accounts.find((a) => a.id === targetId);
  if (!target) return { error: "This account could not be found." };
  const problem = staffChangeProblem(change, {
    actorId: me.userId,
    targetId,
    targetRole: target.role,
    targetActive: target.active,
    newRole,
    activeAdmins: accounts.filter((a) => a.active && a.role === "staff_admin").length,
  });
  return problem ? { error: problem } : { me, target };
}

/** Adds a staff member with a temporary password. They choose their own at first sign-in. */
export async function addStaff(_previous: StaffFormState, form: FormData): Promise<StaffFormState> {
  const me = await requireStaff("staff_accounts");
  const values = {
    fullName: String(form.get("fullName") ?? "").trim().replace(/\s+/g, " "),
    email: String(form.get("email") ?? "").trim().toLowerCase(),
    role: String(form.get("role") ?? ""),
  };
  const fields: Record<string, string> = {};
  if (values.fullName.length < 2 || values.fullName.length > 120) fields.fullName = "Enter their full name.";
  if (!z.email().max(254).safeParse(values.email).success) fields.email = "Enter their work email address.";
  else if (!isWorkEmail(values.email, allowedEmailDomains())) fields.email = "Use a company email address. Other addresses cannot sign in.";
  const parsedRole = role.safeParse(values.role);
  if (!parsedRole.success) fields.role = "Choose a role.";
  if (Object.keys(fields).length || !parsedRole.success) return { fields, values };

  const admin = createAdminClient();
  const password = temporaryPassword(values.fullName, randomInt);
  const { data, error } = await admin.auth.admin.createUser({ email: values.email, password, email_confirm: true });
  if (error || !data.user) {
    if (error?.code === "email_exists" || error?.status === 422) return { fields: { email: "Someone with this email already has an account." }, values };
    return { ...failed("addStaff createUser", error?.code), values };
  }

  const { error: profileError } = await admin
    .from("staff_profiles")
    .insert({ user_id: data.user.id, full_name: values.fullName, role: parsedRole.data, must_change_password: true });
  if (profileError) {
    // Undo the half-made account so the email can be used again.
    await admin.auth.admin.deleteUser(data.user.id);
    return { ...failed("addStaff profile", profileError.code), values };
  }

  await logActivity({ action: "staff.added", actor: me.userId, subjectType: "staff", subjectId: data.user.id, detail: { role: parsedRole.data } });
  refresh();
  return { created: { name: values.fullName, email: values.email, temporaryPassword: password } };
}

/** Changes someone's role. Takes effect at once. */
export async function changeStaffRole(targetId: string, _previous: StaffFormState, form: FormData): Promise<StaffFormState> {
  const newRole = role.safeParse(form.get("role"));
  if (!newRole.success) return { error: "Choose a role." };
  const ready = await prepare("role", targetId, newRole.data);
  if ("error" in ready) return ready;

  const { error } = await createAdminClient().from("staff_profiles").update({ role: newRole.data }).eq("user_id", targetId);
  if (error) return failed("changeStaffRole", error.code);
  await logActivity({ action: "staff.role_changed", actor: ready.me.userId, subjectType: "staff", subjectId: targetId, detail: { from: ready.target.role, to: newRole.data } });
  refresh();
  return { saved: `${ready.target.name} is now ${ROLE_LABEL[newRole.data]}. Recorded in the activity log.` };
}

/** Ends a lock after too many wrong passwords or codes. */
export async function unlockStaff(targetId: string): Promise<StaffFormState> {
  const ready = await prepare("unlock", targetId);
  if ("error" in ready) return ready;
  const admin = createAdminClient();
  const keys = [lockKey("second-step", targetId), ...(ready.target.email ? [lockKey("email", ready.target.email)] : [])];
  for (const key of keys) {
    const { error } = await admin.rpc("clear_sign_in_attempts", { p_email_hash: key });
    if (error) return failed("unlockStaff", error.code);
  }
  await logActivity({ action: "staff.unlocked", actor: ready.me.userId, subjectType: "staff", subjectId: targetId });
  refresh();
  return { saved: `${ready.target.name} can sign in again.` };
}

/** Sends a single-use reset link to their work email. */
export async function sendStaffPasswordReset(targetId: string): Promise<StaffFormState> {
  const ready = await prepare("reset_password", targetId);
  if ("error" in ready) return ready;
  if (!ready.target.email) return { error: "This account has no email address." };
  const { error } = await createAdminClient().auth.resetPasswordForEmail(ready.target.email, {
    redirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/sign-in/new-password`,
  });
  if (error) {
    if (error.status === 429) return { error: "Too many emails were sent recently. Wait a while, then try again." };
    return failed("sendStaffPasswordReset", error.code);
  }
  await logActivity({ action: "staff.password_reset_sent", actor: ready.me.userId, subjectType: "staff", subjectId: targetId });
  return { saved: `Reset link sent to ${ready.target.email}.` };
}

/** For a lost phone: removes their authenticator. They set it up again at their next sign-in. */
export async function resetStaffVerification(targetId: string): Promise<StaffFormState> {
  const ready = await prepare("reset_verification", targetId);
  if ("error" in ready) return ready;
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: targetId });
  if (error) return failed("resetStaffVerification list", error.code);
  for (const factor of data?.factors ?? []) {
    const { error: deleteError } = await admin.auth.admin.mfa.deleteFactor({ userId: targetId, id: factor.id });
    if (deleteError) return failed("resetStaffVerification delete", deleteError.code);
  }
  await admin.rpc("clear_sign_in_attempts", { p_email_hash: lockKey("second-step", targetId) });
  await logActivity({ action: "staff.verification_reset", actor: ready.me.userId, subjectType: "staff", subjectId: targetId });
  refresh();
  return { saved: `Verification reset. ${ready.target.name} sets up Microsoft Authenticator again at their next sign-in.` };
}

/** Turns an account off (they can no longer sign in) or back on. Their records are kept. */
export async function setStaffActive(targetId: string, active: boolean): Promise<StaffFormState> {
  const ready = await prepare(active ? "reactivate" : "deactivate", targetId);
  if ("error" in ready) return ready;
  const admin = createAdminClient();
  // Block sign-in at Supabase too, so an open session cannot renew itself.
  const { error: banError } = await admin.auth.admin.updateUserById(targetId, { ban_duration: active ? "none" : BLOCKED });
  if (banError) return failed("setStaffActive ban", banError.code);
  const { error } = await admin.from("staff_profiles").update({ active }).eq("user_id", targetId);
  if (error) return failed("setStaffActive", error.code);
  await logActivity({ action: active ? "staff.reactivated" : "staff.deactivated", actor: ready.me.userId, subjectType: "staff", subjectId: targetId });
  refresh();
  return { saved: active ? `${ready.target.name} can sign in again.` : `${ready.target.name}'s account is deactivated.` };
}
