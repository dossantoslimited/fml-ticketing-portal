"use server";

import { redirect } from "next/navigation";
import { findByDocumentNumber } from "@/data/accounts";
import { requireStaff } from "@/lib/auth/session";

/**
 * The search box in the menu. Sent as a form post, not a web address, so a passport number typed
 * here never ends up in the browser history or in server logs.
 *   - An exact passport or Ghana Card number opens that person's profile.
 *   - Anything else searches Personnel by name, company or nationality.
 */
export async function searchPersonnel(form: FormData): Promise<void> {
  await requireStaff("accounts");
  const typed = String(form.get("q") ?? "").trim().slice(0, 100);
  if (!typed) redirect("/passengers");
  // Document numbers always contain digits; names do not.
  if (/\d/.test(typed)) {
    const found = await findByDocumentNumber(typed);
    redirect(found ? `/${found.isCustomer ? "customers" : "passengers"}/${found.id}` : "/passengers?notfound=1");
  }
  redirect(`/passengers?${new URLSearchParams({ q: typed })}`);
}
