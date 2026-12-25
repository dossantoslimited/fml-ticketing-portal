"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { isValidEntryNumber, tidyCountry, tidyEntryNumber } from "@/domain/entry-documents";
import { toDateOnly } from "@/domain/readiness";
import { CONTENT_TYPE } from "@/domain/upload-rules";
import { requireStaff } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import type { AccountFormState } from "@/server/accounts/form-state";
import { logActivity } from "@/server/activity-log";
import { BUCKET, checkedFile, removeFiles, removeFolders } from "./files";

/**
 * Adding and deleting visas and permits. Checks everything again on the server, writes as the
 * signed-in staff member so the database's rules apply, and logs without numbers or names.
 */

const id = z.uuid();
const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const isIsoDate = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(toDateOnly(iso).getTime()) && toDateOnly(iso).toISOString().slice(0, 10) === iso;

function failed(step: string, error: { code?: string } | null): AccountFormState {
  console.error(`${step} failed`, { code: error?.code });
  if (error?.code === "42501") return { error: "This could not be saved. The profile may be closed, or you may not have permission." };
  if (error?.code === "23514") return { error: "Some details were not accepted. Check the fields and try again." };
  if (error?.code === "P0002") return { error: "This record could not be found. It may already be deleted." };
  return { error: "The change could not be saved. Check your connection, then try again." };
}

const FIELDS = ["kind", "country", "permitType", "documentNumber", "issuedOn", "expiresOn"];

/** Add a visa or permit to a person. The file is optional. The person's id is bound by the page. */
export async function addEntryDocument(passengerId: string, _previous: AccountFormState, form: FormData): Promise<AccountFormState> {
  const staff = await requireStaff("documents");
  const values = Object.fromEntries(FIELDS.map((f) => [f, text(form, f)]));
  if (!id.safeParse(passengerId).success) return { error: "This profile could not be found.", values };
  const { kind, issuedOn, expiresOn, permitType } = values;
  if (kind !== "visa" && kind !== "permit") return { error: "Choose Visa or Permit.", values };

  const country = tidyCountry(values.country);
  const number = tidyEntryNumber(values.documentNumber);
  const fields: Record<string, string> = {};
  if (kind === "visa" && (country.length < 2 || country.length > 60)) fields.country = "Enter the country the visa is for.";
  if (kind === "permit" && permitType !== "work" && permitType !== "residence") fields.permitType = "Choose the permit type.";
  if (!isValidEntryNumber(number)) fields.documentNumber = "Enter the number as printed: letters, digits, - and / only.";
  if (!isIsoDate(expiresOn)) fields.expiresOn = "Enter the expiry date from the document.";
  if (issuedOn && !isIsoDate(issuedOn)) fields.issuedOn = "Enter a real date, or leave it empty.";
  else if (issuedOn && !fields.expiresOn && issuedOn >= expiresOn) fields.issuedOn = "The issue date must be before the expiry date.";

  // The file is optional, but one that was chosen must be a real JPG, PNG or PDF.
  const chosen = form.get("file");
  const file = chosen instanceof File && chosen.size > 0 ? await checkedFile(chosen) : null;
  if (file && "problem" in file) fields.file = `${file.problem}`;
  if (Object.keys(fields).length) return { fields, values };

  const supabase = await createUserClient();
  let folder: string | null = null;
  const paths: string[] = [];
  if (file && !("problem" in file)) {
    folder = `${passengerId}/${randomUUID()}`;
    const path = `${folder}/file.${file.kind}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, file.bytes, { contentType: CONTENT_TYPE[file.kind], upsert: false });
    if (error) return { error: "The file could not be stored. Check your connection, then try again.", values };
    paths.push(path);
  }

  const { error } = await supabase.from("entry_documents").insert({
    passenger_id: passengerId,
    kind,
    country: kind === "visa" ? country : null,
    permit_type: kind === "permit" ? permitType : null,
    document_number: number,
    issued_on: issuedOn || null,
    expires_on: expiresOn,
    storage_path: folder,
    file_name: file && !("problem" in file) ? file.name : null,
  });
  if (error) {
    await removeFiles(paths);
    return { ...failed("addEntryDocument", error), values };
  }

  await logActivity({ action: kind === "visa" ? "document.visa_added" : "document.permit_added", actor: staff.userId, subjectType: "passenger", subjectId: passengerId });
  refresh();
  return { saved: kind === "visa" ? "Visa saved." : "Permit saved." };
}

/** Delete a visa or permit added by mistake, with its file. */
export async function deleteEntryDocument(entryId: string, passengerId: string): Promise<AccountFormState> {
  const staff = await requireStaff("accounts");
  if (!id.safeParse(entryId).success) return { error: "This record could not be found." };
  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("delete_entry_document", { p_id: entryId });
  if (error) return failed("deleteEntryDocument", error);
  if (typeof data === "string" && data) await removeFolders([data]);
  await logActivity({ action: "document.visa_permit_deleted", actor: staff.userId, subjectType: "passenger", subjectId: passengerId });
  refresh();
  return { saved: "Deleted." };
}
