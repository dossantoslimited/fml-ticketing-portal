import { addMonths, toDateOnly } from "./readiness";
import { DEFAULT_RULES, soonMonths, type AgencyRules } from "./rules";
import type { TravelDocument } from "./types";

// Status of a document on its own, shown in the document tables.
export type DocumentStatus = "valid" | "expiring_soon" | "expired" | "not_verified";

// Labels for each status.
export const DOCUMENT_STATUS_LABEL: Record<DocumentStatus, string> = {
  valid: "Valid",
  expiring_soon: "Expiring soon",
  expired: "Expired",
  not_verified: "Not verified",
};

// Works out the status from verification and expiry date. Unverified documents never count as valid.
// "Expiring soon" means within the widest warning band for its type (Settings → Document rules).
export function documentStatus(doc: TravelDocument, today: Date, rules: Pick<AgencyRules, "passportBands" | "ghanaBands"> = DEFAULT_RULES): DocumentStatus {
  if (doc.verification !== "verified" || !doc.expiresOn) return "not_verified";
  const expiry = toDateOnly(doc.expiresOn);
  if (expiry < today) return "expired";
  if (expiry < addMonths(today, soonMonths(rules, doc.type))) return "expiring_soon";
  return "valid";
}

// Display names for each document type.
export const DOCUMENT_TYPE_LABEL = { passport: "Passport", ghana_card: "Ghana Card" } as const;
