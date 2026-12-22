"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";
import { logActivity } from "@/server/activity-log";
import type { AccountFormState } from "@/server/accounts/form-state";

// Deleting: Staff Admins and Staff (decided 2026-12-22). Reopening: Staff Admins only.
// The database checks the role again inside the delete functions and the reopen trigger. Deleting is permanent; the activity log keeps a note.

const BUCKET = "travel-documents";
const id = z.uuid();

const failed = (action: string, code?: string): AccountFormState => {
  console.error(`${action} failed`, { code });
  if (code === "42501") return { error: "You do not have permission to do this." };
  if (code === "P0002") return { error: "This record could not be found. It may already be deleted." };
  return { error: "The change could not be saved. Check your connection, then try again." };
};

// Staff Admins and Staff (the "accounts" area); IT is sent to No access.
const requireDeleter = () => requireStaff("accounts");

async function requireAdmin() {
  const me = await requireStaff("accounts");
  return me.role === "staff_admin" ? me : null;
}

// Removes every file in the given storage folders. A failure is logged but does not undo the delete.
async function removeFolders(folders: string[]) {
  const bucket = createAdminClient().storage.from(BUCKET);
  for (const folder of folders) {
    const { data } = await bucket.list(folder);
    const paths = (data ?? []).map((f) => `${folder}/${f.name}`);
    if (!paths.length) continue;
    const { error } = await bucket.remove(paths);
    if (error) console.error("document file removal failed", { count: paths.length });
  }
}

/** Deletes one document and its file. An older document it had replaced becomes current again. */
export async function deleteDocument(documentId: string, passengerId: string): Promise<AccountFormState> {
  const me = await requireDeleter();
  if (!id.safeParse(documentId).success) return { error: "This document could not be found." };

  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("delete_document", { p_document_id: documentId });
  if (error) return failed("deleteDocument", error.code);
  if (typeof data === "string" && data) await removeFolders([data]);

  await logActivity({ action: "document.deleted", actor: me.userId, subjectType: "passenger", subjectId: passengerId });
  refresh();
  return { saved: "Document deleted." };
}

/** Deletes a passenger or customer, with all their documents, files and trips. */
export async function deletePassenger(passengerId: string, backTo: string): Promise<AccountFormState> {
  const me = await requireDeleter();
  if (!id.safeParse(passengerId).success) return { error: "This profile could not be found." };

  const supabase = await createUserClient();
  const { data, error } = await supabase.rpc("delete_passenger", { p_passenger_id: passengerId });
  if (error) return failed("deletePassenger", error.code);
  if (Array.isArray(data)) await removeFolders(data.filter((p): p is string => typeof p === "string"));

  await logActivity({ action: "passenger.deleted", actor: me.userId, subjectType: "passenger", subjectId: passengerId });
  redirect(backTo.startsWith("/clients/") || backTo === "/customers" ? backTo : "/passengers");
}

/** Reopens a closed profile. */
export async function reopenPassenger(passengerId: string): Promise<AccountFormState> {
  const me = await requireAdmin();
  if (!me) return { error: "Only a Staff Admin can reopen a profile." };
  if (!id.safeParse(passengerId).success) return { error: "This profile could not be found." };

  const supabase = await createUserClient();
  const { data, error } = await supabase.from("passengers").update({ closed_at: null, closed_reason: null }).eq("id", passengerId).not("closed_at", "is", null).select("id");
  if (error) return failed("reopenPassenger", error.code);
  if (!data?.length) return { error: "This profile is already open, or could not be found." };

  await logActivity({ action: "passenger.reopened", actor: me.userId, subjectType: "passenger", subjectId: passengerId });
  refresh();
  return { saved: "Profile reopened." };
}
