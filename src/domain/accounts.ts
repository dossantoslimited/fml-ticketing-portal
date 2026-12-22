import { toDateOnly } from "./readiness";
import type { AgencyRules } from "./rules";
import { DOCUMENT_TYPE_LABEL, documentStatus } from "./documents";
import type { TravelDocument } from "./types";

/**
 * Rules for clients and passengers. Pure functions: no I/O, easy to test.
 */

// ---------- client names ----------

/** "Kente Capital Partners Ltd." and "kente capital partners" both become "kentecapitalpartners". */
export function normaliseClientName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(ltd|limited|plc|services|company|co|inc)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * An already registered client whose name looks the same as the one being typed, if any.
 * Short entries (under 4 letters) are not compared, to avoid false alarms while typing.
 */
export function findSimilarClient<T extends { name: string }>(typed: string, clients: readonly T[]): T | undefined {
  const n = normaliseClientName(typed);
  if (n.length < 4) return undefined;
  return clients.find((c) => {
    const existing = normaliseClientName(c.name);
    return existing.length > 0 && (existing.includes(n) || n.includes(existing));
  });
}

// ---------- contact details ----------

/** name@company.com: something, an @, something, a dot, something. */
export const isValidEmail = (value: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim()) && value.trim().length <= 254;

/** +233 24 410 2271: optional +, then 7 to 20 digits and spaces. */
export const isValidPhone = (value: string) => /^\+?[0-9 ]{7,20}$/.test(value.trim()) && /\d{7}/.test(value.replace(/\D/g, ""));

/** Collapses repeated spaces so "+233  24 410" is stored as "+233 24 410". */
export const tidyPhone = (value: string) => value.trim().replace(/\s+/g, " ");

// ---------- passenger details ----------

export type Sex = "F" | "M" | "X";
export const SEX_LABEL: Record<Sex, string> = { F: "Female", M: "Male", X: "Not specified" };

/** Why a profile was closed. The keys match the database. */
export type CloseReason = "changed_employer" | "left_company" | "requested_by_client" | "other";
export const CLOSE_REASON_LABEL: Record<CloseReason, string> = {
  changed_employer: "Changed employer",
  left_company: "Left company",
  requested_by_client: "Requested by client",
  other: "Other",
};

/** True for a real past date from 1900 onwards. Birth dates in the future are typing mistakes. */
export function isValidBirthDate(iso: string, today: Date): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const d = toDateOnly(iso);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso && iso >= "1900-01-01" && d <= today;
}

// ---------- primary document ----------

/** Document status as the passenger tables show it: the document statuses, plus "Missing". */
export type PassengerDocStatus = ReturnType<typeof documentStatus> | "missing";

export const PASSENGER_DOC_STATUS_LABEL: Record<PassengerDocStatus, string> = {
  valid: "Valid",
  expiring_soon: "Expiring soon",
  expired: "Expired",
  not_verified: "Not verified",
  missing: "Missing",
};

/**
 * The document the tables show for a passenger.
 * A verified document wins over an unverified one, a passport over a Ghana Card, and newer over older.
 */
export function primaryDocument(documents: readonly TravelDocument[]): TravelDocument | undefined {
  const rank = (d: TravelDocument) => [d.verification === "verified" ? 1 : 0, d.type === "passport" ? 1 : 0, d.uploadedAt] as const;
  return [...documents]
    .filter((d) => d.verification !== "rejected")
    .sort((a, b) => {
      const [av, ap, au] = rank(a);
      const [bv, bp, bu] = rank(b);
      return bv - av || bp - ap || bu.localeCompare(au);
    })[0];
}

/** "Passport, expires 03 Apr 2027" style summary parts, and the status for the chip. */
export function documentSummary(
  documents: readonly TravelDocument[],
  today: Date,
  rules?: Pick<AgencyRules, "passportBands" | "ghanaBands">,
): { label?: string; expiresOn?: string; status: PassengerDocStatus } {
  const doc = primaryDocument(documents);
  if (!doc) return { status: "missing" };
  return { label: DOCUMENT_TYPE_LABEL[doc.type], expiresOn: doc.expiresOn, status: documentStatus(doc, today, rules) };
}

/** True when the document status needs someone's attention. */
export const isDocumentIssue = (status: PassengerDocStatus) => status === "expired" || status === "expiring_soon" || status === "missing";
