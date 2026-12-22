import { parse } from "mrz";
import type { DocumentType } from "./types";

/**
 * Reading the machine-readable zone (MRZ): the two lines of letters, numbers and < signs at the
 * bottom of a passport photo page, or the three lines on the back of a Ghana Card.
 * The MRZ has check digits, so a misread number or date can be detected. This file turns
 * text read from a photo into form fields, each marked "read", "uncertain" or "not read".
 */

/** The fields on the verify screen, in screen order. */
export const DOCUMENT_FIELDS = ["fullName", "documentNumber", "nationality", "dateOfBirth", "sex", "issuedOn", "expiresOn"] as const;
export type DocumentField = (typeof DOCUMENT_FIELDS)[number];

/** read: passed its check. uncertain: read, but failed a check. not_read: must be typed. */
export type Confidence = "read" | "uncertain" | "not_read";

export interface ReadValue {
  value: string;
  confidence: Confidence;
  /** Why a value is uncertain, when there is a specific reason. */
  note?: string;
}

/**
 * Pairs the check digit can never tell apart, because their values differ by a multiple of 10:
 * G and 6, S and 8. They also look alike in print, so a number containing them is always checked by a person.
 */
const LOOKALIKES = /[G6S8]/;
const LOOKALIKE_NOTE = "G and 6, and S and 8, look alike and the check digit cannot tell them apart. Compare the number with the page.";

export interface MrzReading {
  documentType: DocumentType;
  fields: Record<DocumentField, ReadValue>;
}

// Nationality codes staff meet most often. Others are shown as the three-letter code.
const NATIONALITY: Record<string, string> = {
  GHA: "Ghanaian",
  NGA: "Nigerian",
  TGO: "Togolese",
  BEN: "Beninese",
  CIV: "Ivorian",
  BFA: "Burkinabe",
  SEN: "Senegalese",
  CMR: "Cameroonian",
  ZAF: "South African",
  KEN: "Kenyan",
  GBR: "British",
  USA: "American",
  CAN: "Canadian",
  FRA: "French",
  DEU: "German",
  NLD: "Dutch",
  CHN: "Chinese",
  IND: "Indian",
  LBN: "Lebanese",
};

/** Turns a three-letter code into a nationality, for example GHA into Ghanaian. */
export const nationalityName = (code: string) => NATIONALITY[code] ?? code;

/** Ghana Card numbers look like GHA-123456789-0. */
export const GHANA_CARD_NUMBER = /^GHA-\d{9}-\d$/;
/** Passport numbers: letters and digits, 6 to 9 characters. */
export const PASSPORT_NUMBER = /^[A-Z0-9]{6,9}$/;

/** Tidies a typed document number: capitals, no spaces; Ghana Card numbers get their dashes. */
export function tidyDocumentNumber(type: DocumentType, raw: string): string {
  const s = raw.toUpperCase().replace(/[\s]/g, "");
  if (type === "ghana_card") {
    const digits = s.replace(/^GHA-?/, "").replace(/-/g, "");
    if (/^\d{10}$/.test(digits)) return `GHA-${digits.slice(0, 9)}-${digits.slice(9)}`;
  }
  return s;
}

/** True when a document number has the right shape for its type. */
export const isValidDocumentNumber = (type: DocumentType, number: string) =>
  (type === "ghana_card" ? GHANA_CARD_NUMBER : PASSPORT_NUMBER).test(number);

/**
 * Turns a 6-digit MRZ date (YYMMDD) into yyyy-mm-dd. Birth dates are never in the future,
 * so "88" means 1988; expiry dates are always this century. Returns "" for impossible dates.
 */
export function mrzDate(yymmdd: string, kind: "birth" | "expiry", today: Date): string {
  if (!/^\d{6}$/.test(yymmdd)) return "";
  const yy = Number(yymmdd.slice(0, 2));
  const thisYear = today.getUTCFullYear() % 100;
  const year = kind === "expiry" ? 2000 + yy : yy > thisYear ? 1900 + yy : 2000 + yy;
  const iso = `${year}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : "";
}

/** Cleans text read from a photo into candidate MRZ lines: capitals, digits and < only. */
export function mrzLines(text: string): string[] {
  return text
    .toUpperCase()
    .replace(/[«‹(\[{]/g, "<")
    .split(/\r?\n/)
    .map((line) => line.replace(/[^A-Z0-9<]/g, ""))
    .filter((line) => line.length >= 25 && line.includes("<"));
}

// Pads with < or trims a line to the exact length its format needs.
function fit(line: string, length: number): string {
  if (line.length === length) return line;
  if (line.length < length) return line.padEnd(length, "<");
  // Extra characters are usually stray < at the end; remove those first.
  const trimmed = line.replace(/<+$/, (tail) => tail.slice(0, Math.max(0, tail.length - (line.length - length))));
  return trimmed.slice(0, length).padEnd(length, "<");
}

type Parsed = ReturnType<typeof parse>;

/**
 * Characters the reader often sees instead of the < filler sign. Names have no check digit,
 * so these can slip into a name unnoticed: "ABENA<<<<<" read as "ABENAKLLLL".
 */
const FILLER_LOOKALIKES = "<KLCEQRXSZ";

// Repairs the first passport line: it must start with "P<" and the country code.
function repairPassportFirstLine(line: string, country: string): string {
  if (/^[A-Z]{3}$/.test(country)) {
    const at = line.slice(0, 7).indexOf(country);
    // "CGHA…" or "PKGHA…": the start was misread or dropped; rebuild it around the country code.
    if (at >= 0 && line.slice(0, at + 3) !== `P<${country}`) return `P<${line.slice(at)}`;
  }
  return line;
}

// Finds a passport (2 lines of 44) or ID card (3 lines of 30) among the candidate lines.
function parseLines(lines: string[]): { result: Parsed; nameLine: string } | null {
  const attempts: { lines: string[]; nameLine: number }[] = [];

  // Passport: the second line (number, dates) is the most reliable; the first is the line before it.
  for (let i = lines.length - 1; i >= 1; i--) {
    const second = lines[i];
    if (second.length < 38 || second.length > 48 || !/\d{6}/.test(second)) continue;
    const fitted2 = fit(second, 44);
    const first = repairPassportFirstLine(lines[i - 1], fitted2.slice(10, 13));
    if (first.length < 20) continue;
    attempts.push({ lines: [fit(first, 44), fitted2], nameLine: 0 });
    break;
  }
  // ID card: the middle line (birth date, sex, expiry) has a fixed pattern; the lines around it
  // are the first and last, whatever junk was read before or after them.
  for (let i = lines.length - 2; i >= 1; i--) {
    const middle = lines[i].match(/\d{7}[MFX<]\d{7}[A-Z<]{3}[A-Z0-9<]*/)?.[0];
    if (!middle) continue;
    const fitted2 = fit(middle, 30);
    const country = fitted2.slice(15, 18);
    let first = lines[i - 1];
    const at = /^[A-Z]{3}$/.test(country) ? first.slice(0, 10).indexOf(country) : -1;
    if (at >= 2) first = first.slice(at - 2);
    attempts.push({ lines: [fit(first, 30), fitted2, fit(lines[i + 1], 30)], nameLine: 2 });
    break;
  }

  for (const attempt of attempts) {
    try {
      const result = parse(attempt.lines, { autocorrect: true });
      if (result.format === "TD3" || result.format === "TD1") {
        const nameLine = attempt.lines[attempt.nameLine];
        return { result, nameLine: result.format === "TD3" ? nameLine.slice(5) : nameLine };
      }
    } catch {
      // Not this format; try the next.
    }
  }
  return null;
}

/** Letters-only words of a name: "Abena Owusu-Ansah" gives ABENA, OWUSU, ANSAH. */
const nameWords = (name: string) => name.toUpperCase().split(/[^A-Z]+/).filter(Boolean);

/**
 * The name from the name field of the code, with misread filler signs removed.
 * `clean` is true only when every filler sign was read as <, so nothing had to be guessed.
 */
export function readName(field: string): { value: string; clean: boolean } {
  // Cut the filler run at the end, including letters that are really misread < signs.
  // A name that really ends in one of those letters (ERIC) loses it here; such names are then
  // marked for checking, and the profile comparison below sees the full line.
  let end = field.length;
  while (end > 0 && FILLER_LOOKALIKES.includes(field[end - 1])) end -= 1;
  // If the run starts with up to 3 letters and then a real <, those letters end the name
  // (GRACE<<<< keeps its C and E). A longer run of letters is misread filler.
  const firstReal = field.indexOf("<", end);
  if (firstReal >= 0 && firstReal - end <= 3 && /^<*$/.test(field.slice(firstReal))) end = firstReal;
  const tail = field.slice(end);
  const body = field.slice(0, end);
  const clean = /^<*$/.test(tail) && /^[A-Z<]+$/.test(body);
  const [surname, given = ""] = body.split(/<<+/);
  const words = (part: string) => part.split("<").filter(Boolean).join(" ");
  const value = [words(given), words(surname)].filter(Boolean).join(" ");
  return { value, clean: clean && Boolean(value) };
}

/**
 * True when the code's name field holds exactly the words of `profileName`, allowing for
 * separators read as letters ("OWUSU<ANSAH" seen as "OWUSUSANSAH").
 */
export function nameMatchesProfile(field: string, profileName: string): boolean {
  const words = nameWords(profileName).sort((a, b) => b.length - a.length);
  if (!words.length) return false;
  let rest = field;
  for (const word of words) {
    const at = rest.indexOf(word);
    if (at < 0) return false;
    rest = `${rest.slice(0, at)}#${rest.slice(at + word.length)}`;
  }
  // Everything after the last word is filler; between words only separators may remain.
  const leftover = rest.slice(0, rest.lastIndexOf("#") + 1).replace(/#/g, "");
  if (![...rest.slice(rest.lastIndexOf("#") + 1)].every((c) => FILLER_LOOKALIKES.includes(c))) return false;
  return leftover.length <= 2 * words.length && [...leftover].every((c) => FILLER_LOOKALIKES.includes(c));
}

/**
 * Reads the fields from text read off a document photo. Returns null when no MRZ was found,
 * in which case staff type every field. With `profileName`, a name that matches the person's
 * profile is filled in exactly as on the profile.
 */
export function readMrz(text: string, today: Date, profileName?: string): MrzReading | null {
  const found = parseLines(mrzLines(text));
  if (!found) return null;
  const { result, nameLine } = found;
  // A field counts as read only when it and its check digit (if any) passed.
  const ok = (...names: string[]) => names.every((name) => result.details.find((d) => d.field === name)?.valid !== false);
  const value = (name: string) => {
    const v = (result.fields as Record<string, string | null | undefined>)[name];
    return typeof v === "string" ? v : "";
  };
  const field = (v: string, valid: boolean): ReadValue => ({ value: v, confidence: !v ? "not_read" : valid ? "read" : "uncertain" });

  const documentType: DocumentType = result.format === "TD3" ? "passport" : "ghana_card";

  // Ghana Card: the card number (GHA-XXXXXXXXX-X) is in the optional field, not the document number.
  let number = field(value("documentNumber"), ok("documentNumber", "documentNumberCheckDigit"));
  if (documentType === "ghana_card") {
    const digits = `${value("optional1")}${value("optional2")}`.replace(/\D/g, "");
    number = digits.length === 10 ? field(tidyDocumentNumber("ghana_card", digits), true) : field("", false);
  }
  if (number.confidence === "read" && LOOKALIKES.test(number.value)) number = { ...number, confidence: "uncertain", note: LOOKALIKE_NOTE };

  // An unknown country code is left empty for staff to type.
  const nationality = field(value("nationality") ? nationalityName(value("nationality")) : "", ok("nationality"));

  const sexValue = value("sex");
  const sex = field(sexValue === "male" ? "M" : sexValue === "female" ? "F" : sexValue ? "X" : "", ok("sex"));

  // Names have no check digit. A name counts as read only when it matches the profile, or when
  // every filler sign was read correctly; otherwise it is a best guess for staff to check.
  const parsedName = readName(nameLine);
  let fullName: ReadValue;
  if (profileName && nameMatchesProfile(nameLine, profileName)) {
    fullName = { value: profileName.toUpperCase().replace(/\s+/g, " ").trim(), confidence: "read", note: "Matches the name on the profile." };
  } else if (parsedName.clean) {
    fullName = { value: parsedName.value, confidence: "read" };
  } else {
    fullName = parsedName.value
      ? { value: parsedName.value, confidence: "uncertain", note: "Names have no check digit, and the < signs after the name may have been read as letters. Compare the spelling with the page." }
      : { value: "", confidence: "not_read" };
  }

  return {
    documentType,
    fields: {
      fullName,
      documentNumber: number,
      nationality,
      dateOfBirth: field(mrzDate(value("birthDate"), "birth", today), ok("birthDate", "birthDateCheckDigit")),
      sex,
      // The issue date is not in the MRZ; staff type it from the page.
      issuedOn: { value: "", confidence: "not_read" },
      expiresOn: field(mrzDate(value("expirationDate"), "expiry", today), ok("expirationDate", "expirationDateCheckDigit")),
    },
  };
}

/**
 * How good a reading is, for choosing between several tries on the same photo:
 * one point per field read with confidence. 6 means everything except the issue date.
 */
export function readingScore(reading: MrzReading | null): number {
  if (!reading) return -1;
  return DOCUMENT_FIELDS.filter((k) => reading.fields[k].confidence === "read" || (k === "documentNumber" && reading.fields[k].note === LOOKALIKE_NOTE)).length;
}
/** The best a reading can score (the issue date is never in the code). */
export const BEST_SCORE = DOCUMENT_FIELDS.length - 1;
