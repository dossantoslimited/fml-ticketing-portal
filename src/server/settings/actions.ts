"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { isValidPhone, tidyPhone } from "@/domain/accounts";
import { rulesProblems, type AgencyRules } from "@/domain/rules";
import { getAgencyRules } from "@/data/rules";
import { requireStaff } from "@/lib/auth/session";
import { publicEnv } from "@/lib/env/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";
import { logActivity } from "@/server/activity-log";
import type { AccountFormState } from "@/server/accounts/form-state";
import { endSession } from "@/server/auth/actions/shared";

const failed = (action: string, code?: string): AccountFormState => {
  console.error(`${action} failed`, { code });
  if (code === "42501") return { error: "You do not have permission to make this change." };
  return { error: "The change could not be saved. Check your connection, then try again." };
};
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// ---------- your settings ----------

/** Saves your own display name and phone. Email and role are changed by others. */
export async function saveMyProfile(_previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const me = await requireStaff("settings");
  const values = { fullName: text(form, "fullName").replace(/\s+/g, " "), phone: text(form, "phone") };
  const fields: Record<string, string> = {};
  if (values.fullName.length < 2 || values.fullName.length > 120) fields.fullName = "Enter your full name.";
  if (values.phone && !isValidPhone(values.phone)) fields.phone = "Enter a phone number with its country code, for example +233 24 410 2271.";
  if (Object.keys(fields).length) return { fields, values };

  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("staff_profiles")
    .update({ full_name: values.fullName, phone: values.phone ? tidyPhone(values.phone) : null })
    .eq("user_id", me.userId)
    .select("user_id");
  if (error) return { ...failed("saveMyProfile", error.code), values };
  if (!data?.length) return { error: "Your profile could not be saved. Sign in again, then try again.", values };
  await logActivity({ action: "settings.profile_updated", actor: me.userId, subjectType: "staff", subjectId: me.userId });
  refresh();
  return { saved: "Profile saved." };
}

/** Sends a single-use link to your work email to set a new password. */
export async function sendMyPasswordLink(): Promise<AccountFormState> {
  const me = await requireStaff("settings");
  const supabase = await createUserClient();
  const { data } = await supabase.auth.getClaims();
  const email = typeof data?.claims.email === "string" ? data.claims.email : "";
  if (!email) return { error: "Your email address could not be found. Ask a Staff Admin or IT." };
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${publicEnv().NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/sign-in/new-password` });
  if (error) {
    if (error.status === 429) return { error: "Too many emails were sent recently. Wait a while, then try again." };
    return failed("sendMyPasswordLink", error.code);
  }
  await logActivity({ action: "settings.password_link_sent", actor: me.userId });
  return { saved: `We sent a link to ${email}. Open it on this computer to choose a new password.` };
}

/** Moving to a new phone: removes your authenticator and signs you out. You scan a new QR code at the next sign-in. */
export async function moveToNewPhone(): Promise<AccountFormState> {
  const me = await requireStaff("settings");
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: me.userId });
  if (error) return failed("moveToNewPhone list", error.code);
  for (const factor of data?.factors ?? []) {
    const { error: deleteError } = await admin.auth.admin.mfa.deleteFactor({ userId: me.userId, id: factor.id });
    if (deleteError) return failed("moveToNewPhone delete", deleteError.code);
  }
  await logActivity({ action: "auth.authenticator_removed", actor: me.userId, subjectType: "staff", subjectId: me.userId });
  await endSession();
  redirect("/sign-in?reason=new-phone");
}

// ---------- agency settings (Staff Admin only) ----------

const whole = (form: FormData, name: string) => {
  const raw = text(form, name);
  return /^\d{1,3}$/.test(raw) ? Number(raw) : Number.NaN;
};
const bands = (form: FormData, name: string) => form.getAll(name).map((v) => Number(v)).filter((n) => Number.isInteger(n));

// Saves part of the agency rules, after checking all of them together.
async function saveRules(section: "documents" | "sign_in", changes: Partial<AgencyRules>, values: Record<string, string>): Promise<AccountFormState> {
  const me = await requireStaff("agency_settings");
  const { rules } = await getAgencyRules();
  const next = { ...rules, ...changes };
  const problems = rulesProblems(next);
  const fields = Object.fromEntries(Object.entries(problems).filter(([k]) => k in changes)) as Record<string, string>;
  if (Object.keys(fields).length) return { fields, values };

  const columns: Record<keyof AgencyRules, string> = {
    passportMinMonths: "passport_min_months",
    passportBands: "passport_bands",
    ghanaBands: "ghana_bands",
    maxAttempts: "max_attempts",
    lockMinutes: "lock_minutes",
    idleMinutes: "idle_minutes",
  };
  const update = Object.fromEntries(Object.entries(changes).map(([k, v]) => [columns[k as keyof AgencyRules], v]));
  const supabase = await createUserClient();
  const { data, error } = await supabase.from("agency_settings").update(update).eq("id", 1).select("id");
  if (error) {
    if (error.code === "42P01") return { error: "Settings are not set up yet. Run the settings migration in Supabase first.", values };
    return { ...failed("saveRules", error.code), values };
  }
  if (!data?.length) return { error: "Only a Staff Admin can change these settings.", values };
  await logActivity({ action: "settings.rules_updated", actor: me.userId, detail: { section } });
  refresh();
  return { saved: "Changes saved. They apply straight away." };
}

export async function saveDocumentRules(_previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const changes = { passportMinMonths: whole(form, "passportMinMonths"), passportBands: bands(form, "passportBands"), ghanaBands: bands(form, "ghanaBands") };
  return saveRules("documents", changes, { passportMinMonths: text(form, "passportMinMonths") });
}

export async function saveSignInRules(_previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const changes = { maxAttempts: whole(form, "maxAttempts"), lockMinutes: whole(form, "lockMinutes"), idleMinutes: whole(form, "idleMinutes") };
  return saveRules("sign_in", changes, { maxAttempts: text(form, "maxAttempts"), lockMinutes: text(form, "lockMinutes"), idleMinutes: text(form, "idleMinutes") });
}
