"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isValidBirthDate, isValidPhone, tidyPhone } from "@/domain/accounts";
import { isValidDocumentNumber, tidyDocumentNumber } from "@/domain/mrz";
import { toDateOnly } from "@/domain/readiness";
import { CONTENT_TYPE, MAX_FILE_BYTES, kindFromBytes, kindFromName } from "@/domain/upload-rules";
import { requireStaff } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";
import { logActivity } from "@/server/activity-log";
import type { DocumentFormState } from "./form-state";

/**
 * Saving a checked travel document. Like every save in the system, this:
 *   1. checks the person may use the Documents screens,
 *   2. checks every field and file again on the server, whatever the browser already checked,
 *   3. writes as the signed-in staff member, so the database's own rules apply too,
 *   4. records what happened in the activity log, without the document number or personal details.
 * The file goes to private storage only now, after a person has checked the details.
 */

const BUCKET = "travel-documents";
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

// A valid yyyy-mm-dd date.
const isIsoDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(toDateOnly(iso).getTime()) && toDateOnly(iso).toISOString().slice(0, 10) === iso;

// Logs the error code only, and turns it into a message for the screen.
function failed(step: string, error: { code?: string; message?: string } | null): DocumentFormState {
  console.error(`saveDocument ${step} failed`, { code: error?.code });
  if (error?.code === "42501") return { error: "You do not have permission to add documents." };
  if (error?.code === "23514") return { error: "Some details were not accepted. Check the fields and try again." };
  return { error: "The document could not be saved. Check your connection, then try again." };
}

// Reads and checks one uploaded file: size, and that its content really is a JPG, PNG or PDF.
async function checkedFile(value: FormDataEntryValue | null) {
  if (!(value instanceof File) || value.size === 0) return { problem: "Choose the file again." } as const;
  if (value.size > MAX_FILE_BYTES) return { problem: "The file is over 10 MB." } as const;
  const bytes = new Uint8Array(await value.arrayBuffer());
  const kind = kindFromBytes(bytes.subarray(0, 8));
  if (!kind || kindFromName(value.name) === null) return { problem: "This file is not a JPG, PNG or PDF." } as const;
  return { kind, bytes, name: value.name.slice(0, 120) } as const;
}

const target = z.union([z.uuid(), z.literal("new-customer")]);

/** Save a checked passport or Ghana Card. Opens the person's profile afterwards. */
export async function saveDocument(_previous: DocumentFormState, form: FormData): Promise<DocumentFormState> {
  const staff = await requireStaff("documents");
  const today = toDateOnly(new Date().toISOString());

  const passengerId = text(form, "passengerId");
  const type = text(form, "documentType");
  if (!target.safeParse(passengerId).success || (type !== "passport" && type !== "ghana_card")) {
    return { error: "Choose who the document is for and its type, then try again." };
  }
  const isNewCustomer = passengerId === "new-customer";

  // ---------- the details ----------
  const v = {
    fullName: text(form, "fullName").replace(/\s+/g, " ").toUpperCase(),
    documentNumber: tidyDocumentNumber(type, text(form, "documentNumber")),
    nationality: text(form, "nationality"),
    dateOfBirth: text(form, "dateOfBirth"),
    sex: text(form, "sex"),
    issuedOn: text(form, "issuedOn"),
    expiresOn: text(form, "expiresOn"),
  };
  const capture = ["read", "partial", "manual"].includes(text(form, "capture")) ? text(form, "capture") : "manual";

  const fields: Record<string, string> = {};
  if (v.fullName.length < 2 || v.fullName.length > 160 || !/\S+\s+\S+/.test(v.fullName)) fields.fullName = "Enter the full name as printed on the document.";
  if (!isValidDocumentNumber(type, v.documentNumber)) {
    fields.documentNumber = type === "ghana_card" ? "Enter the card number like GHA-123456789-0." : "Enter the passport number: 6 to 9 letters and digits.";
  }
  if (v.nationality.length < 2 || v.nationality.length > 60) fields.nationality = "Enter the nationality.";
  if (!isValidBirthDate(v.dateOfBirth, today)) fields.dateOfBirth = "Enter the date of birth from the document.";
  if (!["F", "M", "X"].includes(v.sex)) fields.sex = "Choose the sex shown on the document.";
  if (!isIsoDate(v.expiresOn)) fields.expiresOn = "Enter the expiry date from the document.";
  if (v.issuedOn && !isIsoDate(v.issuedOn)) fields.issuedOn = "Enter a real date, or leave it empty.";
  if (!fields.expiresOn && !fields.issuedOn && v.issuedOn && v.issuedOn >= v.expiresOn) fields.issuedOn = "The issue date must be before the expiry date.";
  if (!fields.expiresOn && !fields.dateOfBirth && v.expiresOn <= v.dateOfBirth) fields.expiresOn = "The expiry date must be after the date of birth.";
  const phone = text(form, "phone");
  if (isNewCustomer && !isValidPhone(phone)) return { error: "Enter the new customer's phone number in step 1 (click Change), then save again." };
  if (text(form, "checked") !== "yes") fields.checked = "Confirm that you compared every field with the original document.";
  if (Object.keys(fields).length) return { fields };

  // ---------- the files ----------
  // One file per document; a Ghana Card file holds both sides.
  const files = [];
  {
    const file = await checkedFile(form.get("file"));
    if ("problem" in file) return { error: `${type === "passport" ? "Passport file" : "Ghana Card file"}: ${file.problem}` };
    files.push({ ...file, slot: "file" });
  }

  const supabase = await createUserClient();

  // ---------- the person ----------
  if (!isNewCustomer) {
    const { data: person, error } = await supabase.from("passengers").select("id, date_of_birth, closed_at").eq("id", passengerId).maybeSingle();
    if (error) return failed("person", error);
    if (!person || person.closed_at) return { error: "This profile could not be found, or it is closed." };
    // A different date of birth means the document belongs to someone else.
    if (person.date_of_birth && person.date_of_birth !== v.dateOfBirth) {
      return { fields: { dateOfBirth: "This date of birth does not match the person's profile. Check you chose the right person." } };
    }
  }

  // The same number must not already belong to someone else.
  const { data: holder, error: holderError } = await supabase.rpc("document_number_holder", { p_type: type, p_number: v.documentNumber });
  if (holderError) return failed("number check", holderError);
  if (holder && (isNewCustomer || holder !== passengerId)) {
    return { fields: { documentNumber: "This number is already on file for another person. Search for them before adding it again." } };
  }

  // ---------- save: a new customer if needed, the files, then the record ----------
  let personId = passengerId;
  if (isNewCustomer) {
    const { data, error } = await supabase
      .from("passengers")
      .insert({ account_type: "customer", full_name: v.fullName, date_of_birth: v.dateOfBirth, sex: v.sex, nationality: v.nationality, phone: tidyPhone(phone) })
      .select("id")
      .single();
    if (error || !data) return failed("customer", error);
    personId = data.id;
    await logActivity({ action: "customer.added", actor: staff.userId, subjectType: "passenger", subjectId: personId, detail: { from: "document" } });
  }

  const folder = `${personId}/${randomUUID()}`;
  const paths: string[] = [];
  for (const file of files) {
    const path = `${folder}/${file.slot}.${file.kind}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file.bytes, { contentType: CONTENT_TYPE[file.kind], upsert: false });
    if (error) {
      await removeFiles(paths);
      return { error: "The file could not be stored. Check your connection, then try again." };
    }
    paths.push(path);
  }

  const { data: saved, error: saveError } = await supabase
    .from("travel_documents")
    .insert({
      passenger_id: personId,
      type,
      document_number: v.documentNumber,
      expires_on: v.expiresOn,
      issued_on: v.issuedOn || null,
      name_on_document: v.fullName,
      nationality: v.nationality,
      capture,
      verification: "verified",
      storage_path: folder,
      file_name: files.map((f) => f.name).join(", ").slice(0, 200),
    })
    .select("id")
    .single();
  if (saveError || !saved) {
    await removeFiles(paths);
    return failed("record", saveError);
  }

  await logActivity({ action: "document.verified", actor: staff.userId, subjectType: "passenger", subjectId: personId, detail: { type, capture } });
  redirect(`/${isNewCustomer || text(form, "accountKind") === "customer" ? "customers" : "passengers"}/${personId}`);
}

// Removes files stored for a save that then failed. Staff cannot delete files, so the server's own key is used.
async function removeFiles(paths: string[]) {
  if (!paths.length) return;
  const { error } = await createAdminClient().storage.from(BUCKET).remove(paths);
  if (error) console.error("saveDocument cleanup failed", { count: paths.length });
}
