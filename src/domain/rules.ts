/**
 * Agency rules a Staff Admin can change in Settings (Document rules, Sign-in security).
 * The defaults match the database defaults, and are used until the settings are saved.
 */
import type { DocumentType } from "./types";

export interface AgencyRules {
  /** Months a passport must still be valid at departure, for international travel. */
  passportMinMonths: number;
  /** Warn staff this many months before a passport expires. */
  passportBands: number[];
  /** Warn staff this many months before a Ghana Card expires. */
  ghanaBands: number[];
  /** Wrong passwords (or codes) in a row before the account is locked. */
  maxAttempts: number;
  /** How long a lock lasts, in minutes. */
  lockMinutes: number;
  /** Sign out after this many minutes without activity. */
  idleMinutes: number;
}

export const DEFAULT_RULES: AgencyRules = {
  passportMinMonths: 6,
  passportBands: [3, 6, 9],
  ghanaBands: [1, 3],
  maxAttempts: 5,
  lockMinutes: 10,
  idleMinutes: 30,
};

/** The warning bands staff can choose from, as in the design. */
export const PASSPORT_BAND_CHOICES = [9, 6, 3, 1];
export const GHANA_BAND_CHOICES = [6, 3, 1];

/** Allowed ranges, the same as the database checks. */
export const RULE_LIMITS = {
  passportMinMonths: [1, 12],
  maxAttempts: [3, 10],
  lockMinutes: [5, 60],
  idleMinutes: [5, 60],
} as const satisfies Record<string, readonly [number, number]>;

/** A document counts as "expiring soon" within its type's widest warning band. */
export function soonMonths(rules: Pick<AgencyRules, "passportBands" | "ghanaBands">, type: DocumentType): number {
  const bands = type === "passport" ? rules.passportBands : rules.ghanaBands;
  return bands.length ? Math.max(...bands) : 0;
}

/** Checks rules typed in Settings. Returns a message per field that is not acceptable. */
export function rulesProblems(r: AgencyRules): Partial<Record<keyof AgencyRules, string>> {
  const out: Partial<Record<keyof AgencyRules, string>> = {};
  for (const [key, [min, max]] of Object.entries(RULE_LIMITS) as [keyof typeof RULE_LIMITS, readonly [number, number]][]) {
    const v = r[key];
    if (!Number.isInteger(v) || v < min || v > max) out[key] = `Enter a whole number between ${min} and ${max}.`;
  }
  if (!r.passportBands.length || r.passportBands.some((b) => !PASSPORT_BAND_CHOICES.includes(b))) out.passportBands = "Select at least one.";
  if (!r.ghanaBands.length || r.ghanaBands.some((b) => !GHANA_BAND_CHOICES.includes(b))) out.ghanaBands = "Select at least one.";
  return out;
}
