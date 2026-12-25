import { addMonths, toDateOnly } from "./readiness";

/**
 * Rules for visas and permits. They are kept apart from passports and Ghana Cards because a person
 * can hold several at once (one visa per country), and they do not decide travel readiness.
 */

export type EntryKind = "visa" | "permit";
export type PermitType = "work" | "residence";
export const PERMIT_LABEL: Record<PermitType, string> = { work: "Work permit", residence: "Residence permit" };

export interface EntryDocument {
  id: string;
  passengerId: string;
  kind: EntryKind;
  country?: string;
  permitType?: PermitType;
  expiresOn: string;
}

/** "Visa, Ghana" or "Work permit". */
export const entryLabel = (d: Pick<EntryDocument, "kind" | "country" | "permitType">) =>
  d.kind === "visa" ? `Visa, ${d.country ?? "country not given"}` : PERMIT_LABEL[d.permitType ?? "work"];

/** Staff are warned this many months before a visa or permit expires. */
export const ENTRY_WARNING_MONTHS = 3;

export type EntryStatus = "valid" | "expiring_soon" | "expired" | "replaced";

// Two documents cover the same thing when they are visas for one country, or permits of one type.
const covers = (d: EntryDocument) => (d.kind === "visa" ? `visa:${(d.country ?? "").trim().toLowerCase()}` : `permit:${d.permitType}`);

/** True when the person has another one of the same kind that lasts longer, so this one needs no action. */
export const isReplaced = (d: EntryDocument, all: readonly EntryDocument[]) =>
  all.some((o) => o.id !== d.id && o.passengerId === d.passengerId && covers(o) === covers(d) && (o.expiresOn > d.expiresOn || (o.expiresOn === d.expiresOn && o.id > d.id)));

export function entryStatus(d: EntryDocument, all: readonly EntryDocument[], today: Date): EntryStatus {
  if (isReplaced(d, all)) return "replaced";
  const expiry = toDateOnly(d.expiresOn);
  if (expiry < today) return "expired";
  return expiry < addMonths(today, ENTRY_WARNING_MONTHS) ? "expiring_soon" : "valid";
}

/** Capitals, no spaces: how numbers are stored. */
export const tidyEntryNumber = (raw: string) => raw.toUpperCase().replace(/\s+/g, "");
export const isValidEntryNumber = (value: string) => /^[A-Z0-9/-]{3,30}$/.test(value);

/** A country name in one spelling: "ghana" and "GHANA" are both "Ghana". */
export const tidyCountry = (raw: string) =>
  raw
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase());
