import type { DocumentStatus } from "@/domain/documents";
import type { EntryKind } from "@/domain/entry-documents";
import type { PersonnelCategory } from "@/domain/personnel";
import type { DocumentType } from "@/domain/types";

/** Shapes the Documents and Document intake screens receive. Numbers are masked. */

// Expiry bands on the Documents page: expired, then by months left.
export const EXPIRY_BANDS = [
  { key: "expired", label: "Expired" },
  { key: "1", label: "Within 1 month" },
  { key: "3", label: "Within 3 months" },
  { key: "6", label: "Within 6 months" },
  { key: "9", label: "Within 9 months" },
] as const;
export type ExpiryBand = (typeof EXPIRY_BANDS)[number]["key"];

// Tabs on the Documents page.
export const DOCUMENT_TABS = [
  { key: "action", label: "Action required" },
  { key: "passport", label: "Passports" },
  { key: "ghana_card", label: "Ghana Cards" },
  { key: "visa", label: "Visas" },
  { key: "permit", label: "Permits" },
  { key: "superseded", label: "Superseded" },
] as const;
export type DocumentTab = (typeof DOCUMENT_TABS)[number]["key"];

// One row on the Documents page.
export interface DocumentListRow {
  id: string;
  passengerId: string;
  holder: string;
  account: string;
  isCustomer: boolean;
  category?: PersonnelCategory;
  type: DocumentType | EntryKind;
  /** "Passport", "Visa, Ghana", "Work permit". */
  label: string;
  hasFile: boolean;
  numberMasked?: string;
  expiresOn?: string;
  status: DocumentStatus | "superseded";
  band?: ExpiryBand;
  supersededAt?: string;
}

export interface DocumentList {
  rows: DocumentListRow[];
  bandCounts: Record<ExpiryBand, number>;
  actionCount: number;
}

// One person staff can attach a document to, on the upload screen.
export interface IntakePerson {
  id: string;
  name: string;
  clientId?: string;
  /** Profile details: used to warn when the document does not match, and to fill fields the reader missed. */
  dateOfBirth?: string;
  sex?: "F" | "M" | "X";
  nationality?: string;
}

// Everything the upload screen needs to choose who the document is for.
export interface IntakeChoices {
  clients: { id: string; name: string; passengers: IntakePerson[] }[];
  customers: IntakePerson[];
}
