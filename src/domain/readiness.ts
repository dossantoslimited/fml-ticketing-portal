import { DEFAULT_RULES, type AgencyRules } from "./rules";
import type { Passenger, TravelDocument, Trip } from "./types";

/**
 * Travel readiness: the one place that decides whether a passenger can be cleared for a trip.
 * Screens only display what these functions return.
 */

// Outcome of one check. Only "passed" ever counts towards Travel ready.
export type CheckResult = "passed" | "failed" | "review" | "pending";

// One of the three checks shown in the readiness popover.
export interface ReadinessCheck {
  id: "document" | "validity" | "name";
  name: string;
  result: CheckResult;
  note: string;
  /** What staff should do next. Only set when the check has not passed. */
  todo?: string;
}

// The four overall statuses shown on the pill.
export type ReadinessKey = "ready" | "action" | "not_ready" | "pending";

// Overall status with its label and one-line explanation.
export interface Readiness {
  key: ReadinessKey;
  label: string;
  summary: string;
}

/** Agency policy default. Staff Admins change it in Settings → Document rules. */
export const PASSPORT_MIN_VALIDITY_MONTHS = DEFAULT_RULES.passportMinMonths;
/** "Warning" in the design system: the rule is met with less than this many months to spare. */
export const PASSPORT_WARNING_MARGIN_MONTHS = 1;

// ---------- dates (Ghana keeps GMT all year, so UTC dates are Accra dates) ----------

// Strips the time, keeping just the calendar day.
export function toDateOnly(iso: string): Date {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error(`Invalid date: ${iso}`);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Adds calendar months, keeping to the last day of shorter months (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(date: Date, months: number): Date {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(date.getUTCDate(), lastDay)));
}

/** Whole months, then days, from `from` to `to`. Negative spans return zero. */
export function monthsAndDaysBetween(from: Date, to: Date): { months: number; days: number } {
  if (to < from) return { months: 0, days: 0 };
  let months = 0;
  while (addMonths(from, months + 1) <= to) months++;
  const anchor = addMonths(from, months);
  const days = Math.round((to.getTime() - anchor.getTime()) / 86_400_000);
  return { months, days };
}

// "7 months 3 days", "1 month", "0 days".
export function formatSpan({ months, days }: { months: number; days: number }): string {
  const parts: string[] = [];
  if (months) parts.push(`${months} ${months === 1 ? "month" : "months"}`);
  if (days || !months) parts.push(`${days} ${days === 1 ? "day" : "days"}`);
  return parts.join(" ");
}

// ---------- individual checks ----------

// Document names as used inside sentences.
const DOC_LABEL = { passport: "passport", ghana_card: "Ghana Card" } as const;

/**
 * Picks the document a trip relies on: a passport, or for domestic trips a Ghana Card first.
 * The newest verified document governs. A newer upload that is still waiting for
 * verification does not replace it until it is verified.
 */
export function documentForTrip(trip: Trip, documents: TravelDocument[]): TravelDocument | undefined {
  const own = documents
    .filter((d) => d.passengerId === trip.passengerId)
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  const order = trip.domestic ? (["ghana_card", "passport"] as const) : (["passport"] as const);
  for (const type of order) {
    const ofType = own.filter((d) => d.type === type);
    const found = ofType.find((d) => d.verification === "verified") ?? ofType[0];
    if (found) return found;
  }
  return undefined;
}

// Check 1: is the document on file and verified by staff?
function documentCheck(trip: Trip, doc: TravelDocument | undefined): ReadinessCheck {
  const wanted = trip.domestic ? "Ghana Card or passport" : "passport";
  if (!doc) {
    return {
      id: "document",
      name: "Document verified",
      result: "pending",
      note: `No ${wanted} on file.`,
      todo: `Upload the passenger's ${wanted}, then verify it.`,
    };
  }
  const label = DOC_LABEL[doc.type];
  const name = doc.type === "passport" ? "Passport verified" : "Ghana Card verified";
  switch (doc.verification) {
    case "verified":
      return { id: "document", name, result: "passed", note: "Verified by staff. Document number checks passed." };
    case "rejected":
      return {
        id: "document",
        name,
        result: "failed",
        note: `The uploaded ${label} failed verification.`,
        todo: `Ask the passenger for a clear copy or a new ${label}.`,
      };
    default:
      return {
        id: "document",
        name,
        result: "pending",
        note: "Uploaded but not yet verified. An upload is not a verification.",
        todo: `Verify the uploaded ${label}.`,
      };
  }
}

// Check 2: will the document still be valid long enough?
function validityCheck(trip: Trip, doc: TravelDocument | undefined, minMonths: number): ReadinessCheck {
  const name = trip.domestic ? "Valid on travel date" : "Validity at departure";
  if (!doc || doc.verification !== "verified" || !doc.expiresOn) {
    return { id: "validity", name, result: "pending", note: "Checked once the document is verified." };
  }
  const expiry = toDateOnly(doc.expiresOn);

  // Domestic trips: the Ghana Card (or passport) only has to be valid on the day of travel.
  if (trip.domestic) {
    const travelDay = toDateOnly(trip.arrivesAt);
    return expiry >= travelDay
      ? { id: "validity", name, result: "passed", note: "Valid on the day of travel." }
      : {
          id: "validity",
          name,
          result: "failed",
          note: "Expires before the day of travel.",
          todo: "Get a renewed document before departure, then verify it.",
        };
  }

  // International trips: the passport needs the minimum months left at departure, with a 1-month warning margin.
  const departure = toDateOnly(trip.departsAt);
  const left = formatSpan(monthsAndDaysBetween(departure, expiry));
  const minimum = addMonths(departure, minMonths);
  const comfortable = addMonths(departure, minMonths + PASSPORT_WARNING_MARGIN_MONTHS);
  const required = `${minMonths} month${minMonths === 1 ? " is" : "s are"} required`;

  // Below the minimum: fail.
  if (expiry < minimum) {
    return {
      id: "validity",
      name,
      result: "failed",
      note: `${expiry < departure ? "Expired before departure" : `${left} left at departure`}. ${required}.`,
      todo: "Get a renewed passport before departure, then verify it.",
    };
  }
  // Meets the minimum with less than a month to spare: needs review.
  if (expiry < comfortable) {
    return {
      id: "validity",
      name,
      result: "review",
      note: `${left} left at departure, less than a month above the minimum.`,
      todo: "Confirm the airline and destination accept it, or ask for a renewed passport.",
    };
  }
  return { id: "validity", name, result: "passed", note: `${left} left at departure. ${required}.` };
}

// Check 3: does the name on the ticket match the document?
function nameCheck(trip: Trip, passenger: Passenger, doc: TravelDocument | undefined): ReadinessCheck {
  const name = "Name matches booking";
  if (!doc || doc.verification !== "verified") {
    return { id: "name", name, result: "pending", note: "Checked once the document is verified." };
  }
  switch (trip.nameMatch) {
    case "match":
      return { id: "name", name, result: "passed", note: "Matches the name on the ticket." };
    case "mismatch":
      return {
        id: "name",
        name,
        result: "review",
        note: `Ticket shows ${trip.ticketName ?? "a different name"}. The document shows ${passenger.fullName.toUpperCase()}.`,
        todo: "Confirm the name with the airline or correct the booking.",
      };
    default:
      return { id: "name", name, result: "pending", note: "Not compared with the ticket yet.", todo: "Compare the ticket name with the document." };
  }
}

// Runs all three checks for one trip.
export function assessTrip(trip: Trip, passenger: Passenger, documents: TravelDocument[], rules: Pick<AgencyRules, "passportMinMonths"> = DEFAULT_RULES): ReadinessCheck[] {
  const doc = documentForTrip(trip, documents);
  return [documentCheck(trip, doc), validityCheck(trip, doc, rules.passportMinMonths), nameCheck(trip, passenger, doc)];
}

// ---------- overall ----------

// "1 check", "2 checks".
const plural = (n: number) => `${n} ${n === 1 ? "check" : "checks"}`;

/**
 * Overall readiness from check records.
 * A failed check wins, then one needing review, then anything not yet passed.
 * Only when every check has explicitly passed is the passenger travel ready.
 */
export function overallReadiness(checks: ReadonlyArray<{ result: string }>): Readiness {
  const count = (r: CheckResult) => checks.filter((c) => c.result === r).length;
  const failed = count("failed");
  const review = count("review");
  const notPassed = checks.filter((c) => c.result !== "passed").length;

  if (checks.length === 0) {
    return { key: "pending", label: "Pending assessment", summary: "No assessment has been recorded for this trip yet." };
  }
  if (failed) {
    return {
      key: "not_ready",
      label: "Not travel ready",
      summary: `${plural(failed)} failed. The passenger cannot be cleared until ${failed === 1 ? "it is" : "they are"} resolved.`,
    };
  }
  if (review) {
    return { key: "action", label: "Action required", summary: `${plural(review)} ${review === 1 ? "needs" : "need"} attention before departure.` };
  }
  if (notPassed) {
    return { key: "pending", label: "Pending assessment", summary: `${plural(notPassed)} not yet assessed.` };
  }
  return { key: "ready", label: "Travel ready", summary: "All required checks passed." };
}

// Short labels for each check result.
export const CHECK_LABEL: Record<CheckResult, string> = {
  passed: "Passed",
  failed: "Failed",
  review: "Review",
  pending: "Pending",
};
