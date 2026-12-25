"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { findSimilarClient, isValidBirthDate, isValidEmail, isValidPhone, tidyPhone } from "@/domain/accounts";
import { isClientCategory } from "@/domain/personnel";
import { toDateOnly } from "@/domain/readiness";
import { requireStaff } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { logActivity } from "@/server/activity-log";
import type { AccountFormState } from "./form-state";

/**
 * Saving clients and passengers. Every action:
 *   1. checks the person may use the Accounts screens,
 *   2. checks every field on the server, whatever the browser already checked,
 *   3. writes as the signed-in staff member, so the database's own rules apply too,
 *   4. records what happened in the activity log, without personal details.
 */

// ---------- shared helpers ----------

// Ids in hidden fields and bound arguments must look like database ids.
const id = z.uuid();

// Text from a form field, trimmed. Missing fields become "".
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// The values sent, kept so a failed form can show them again.
const valuesOf = (form: FormData, names: string[]) => Object.fromEntries(names.map((n) => [n, text(form, n)]));

// Turns a database error into a message for the screen. Only the error code is logged.
function saveFailed(action: string, error: { code?: string }): AccountFormState {
  console.error(`${action} failed`, { code: error.code });
  if (error.code === "42501") return { error: "You do not have permission to make this change." };
  if (error.code === "23505") return { error: "This record already exists." };
  if (error.code === "23514") return { error: "Some details were not accepted. Check the highlighted fields and try again." };
  return { error: "The change could not be saved. Check your connection, then try again." };
}

// Checks an optional email and phone. Empty is allowed; anything typed must be valid.
function contactErrors(email: string, phone: string): Record<string, string> {
  const fields: Record<string, string> = {};
  if (email && !isValidEmail(email)) fields.email = "Enter an email address like name@company.com.";
  if (phone && !isValidPhone(phone)) fields.phone = "Enter a phone number with its country code, for example +233 24 410 2271.";
  return fields;
}

// ---------- clients ----------

const CLIENT_FIELDS = ["name", "coordinatorName", "email", "phone"];

/** Register client: name, coordinator and contact details. Opens the new client's profile. */
export async function registerClient(_previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const staff = await requireStaff("accounts");
  const values = valuesOf(form, CLIENT_FIELDS);
  const { name, coordinatorName, email, phone } = values;

  // Check each field and collect every problem at once.
  const fields = contactErrors(email, phone);
  if (name.length < 2 || name.length > 160) fields.name = "Enter the client's name.";
  if (coordinatorName.length < 2 || coordinatorName.length > 120) fields.coordinatorName = "Enter the coordinator's full name.";
  if (Object.keys(fields).length) return { fields, values };

  // Refuse a name that looks like a client already on file.
  const supabase = await createUserClient();
  const { data: existing, error: readError } = await supabase.from("clients").select("id, name");
  if (readError) return { ...saveFailed("registerClient read", readError), values };
  const similar = findSimilarClient(name, existing ?? []);
  if (similar) return { duplicate: similar, values };

  // Save, and read back the new id.
  const { data, error } = await supabase
    .from("clients")
    .insert({ name, coordinator_name: coordinatorName, coordinator_email: email || null, coordinator_phone: phone ? tidyPhone(phone) : null })
    .select("id")
    .single();
  if (error || !data) return { ...saveFailed("registerClient", error ?? {}), values };

  await logActivity({ action: "client.registered", actor: staff.userId, subjectType: "client", subjectId: data.id });
  redirect(`/clients/${data.id}`);
}

/** Edit the coordinator card on a client's profile. The client id is bound by the page. */
export async function updateCoordinator(clientId: string, _previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const staff = await requireStaff("accounts");
  if (!id.safeParse(clientId).success) return { error: "This client could not be found." };
  const values = valuesOf(form, ["name", "role", "email", "phone"]);
  const { name, role, email, phone } = values;

  // The design asks for a name, an email and a phone number; the role is optional.
  const fields: Record<string, string> = {};
  if (name.length < 2 || name.length > 120) fields.name = "Enter a name.";
  if (role.length > 80) fields.role = "Keep the role under 80 characters.";
  if (!isValidEmail(email)) fields.email = "Enter an email address like name@company.com.";
  if (!isValidPhone(phone)) fields.phone = "Enter a phone number like +233 30 255 0148.";
  if (Object.keys(fields).length) return { fields, values };

  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("clients")
    .update({ coordinator_name: name, coordinator_role: role || null, coordinator_email: email, coordinator_phone: tidyPhone(phone) })
    .eq("id", clientId)
    .select("id");
  if (error) return { ...saveFailed("updateCoordinator", error), values };
  // No row changed: the client does not exist, or row-level security hid it.
  if (!data?.length) return { error: "This client could not be found.", values };

  await logActivity({ action: "client.coordinator_updated", actor: staff.userId, subjectType: "client", subjectId: clientId });
  refresh();
  return { saved: "Coordinator details saved." };
}

// ---------- passengers ----------

const PASSENGER_FIELDS = ["accountType", "clientId", "category", "fullName", "dateOfBirth", "sex", "nationality", "email", "phone"];

/** Add a passenger under a client, or a private customer. Opens the new profile. */
export async function addPassenger(_previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const staff = await requireStaff("accounts");
  const values = valuesOf(form, PASSENGER_FIELDS);
  const { accountType, clientId, category, fullName, dateOfBirth, sex, nationality, email, phone } = values;

  // Which account the person belongs to comes from the page, as hidden fields.
  const isCustomer = accountType === "customer";
  if (!isCustomer && !(accountType === "client" && id.safeParse(clientId).success)) return { error: "Choose the client this person travels for." };

  // Name, date of birth, sex and nationality are copied exactly from the travel document.
  const fields = contactErrors(email, phone);
  if (!isCustomer && !isClientCategory(category)) fields.category = "Choose Expatriate or Local.";
  if (!phone) fields.phone = "Enter a phone number with its country code, for example +233 24 410 2271.";
  if (fullName.length < 2 || fullName.length > 160) fields.fullName = "Enter the full name exactly as on the travel document.";
  if (!isValidBirthDate(dateOfBirth, toDateOnly(new Date().toISOString()))) fields.dateOfBirth = "Enter a date of birth in the past.";
  if (!["F", "M", "X"].includes(sex)) fields.sex = "Choose the sex shown on the document.";
  if (nationality.length < 2 || nationality.length > 60) fields.nationality = "Enter the nationality, for example Ghanaian.";
  if (Object.keys(fields).length) return { fields, values };

  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("passengers")
    .insert({
      account_type: isCustomer ? "customer" : "client",
      client_id: isCustomer ? null : clientId,
      category: isCustomer ? null : category,
      full_name: fullName,
      date_of_birth: dateOfBirth,
      sex,
      nationality,
      email: email || null,
      phone: tidyPhone(phone),
    })
    .select("id")
    .single();
  if (error || !data) {
    // A client id that does not exist breaks the foreign key.
    if (error?.code === "23503") return { error: "This client could not be found.", values };
    return { ...saveFailed("addPassenger", error ?? {}), values };
  }

  await logActivity({ action: isCustomer ? "customer.added" : "passenger.added", actor: staff.userId, subjectType: "passenger", subjectId: data.id });
  redirect(isCustomer ? `/customers/${data.id}` : `/passengers/${data.id}`);
}

/** Edit a person's category, email and phone. Other details come from the travel document. */
export async function updatePassengerContact(passengerId: string, _previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const staff = await requireStaff("accounts");
  if (!id.safeParse(passengerId).success) return { error: "This profile could not be found." };
  const values = valuesOf(form, ["category", "email", "phone"]);
  const fields = contactErrors(values.email, values.phone);
  // Only a client's person has a category; the form for a walk-in does not send one.
  const hasCategory = form.has("category");
  if (hasCategory && !isClientCategory(values.category)) fields.category = "Choose Expatriate or Local.";
  if (!values.phone) fields.phone = "Enter a phone number with its country code, for example +233 24 410 2271.";
  if (Object.keys(fields).length) return { fields, values };

  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("passengers")
    .update({ email: values.email || null, phone: tidyPhone(values.phone), ...(hasCategory ? { category: values.category } : {}) })
    .eq("id", passengerId)
    .select("id");
  if (error) return { ...saveFailed("updatePassengerContact", error), values };
  if (!data?.length) return { error: "This profile could not be found.", values };

  await logActivity({ action: "passenger.contact_updated", actor: staff.userId, subjectType: "passenger", subjectId: passengerId });
  refresh();
  return { saved: "Changes saved." };
}

const closeReason = z.enum(["changed_employer", "left_company", "requested_by_client", "other"]);

/** Close a profile, with a reason. Only a Staff Admin can reopen it later. */
export async function closePassenger(passengerId: string, _previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const staff = await requireStaff("accounts");
  if (!id.safeParse(passengerId).success) return { error: "This profile could not be found." };
  const reason = closeReason.safeParse(text(form, "reason"));
  if (!reason.success) return { fields: { reason: "Choose a reason." } };

  // Only open profiles are closed, so closing twice changes nothing.
  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("passengers")
    .update({ closed_at: new Date().toISOString(), closed_reason: reason.data })
    .eq("id", passengerId)
    .is("closed_at", null)
    .select("id");
  if (error) return saveFailed("closePassenger", error);
  if (!data?.length) return { error: "This profile is already closed, or could not be found." };

  await logActivity({ action: "passenger.closed", actor: staff.userId, subjectType: "passenger", subjectId: passengerId, detail: { reason: reason.data } });
  refresh();
  return { saved: "Profile closed." };
}
