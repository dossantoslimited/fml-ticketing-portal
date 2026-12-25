import type { CloseReason, PassengerDocStatus, Sex } from "@/domain/accounts";
import type { DocumentStatus } from "@/domain/documents";
import type { EntryKind, EntryStatus } from "@/domain/entry-documents";
import type { ClientCategory, PersonnelCategory, Whereabouts } from "@/domain/personnel";
import type { DocumentAlertRow, TripRow } from "./views";

/** Shapes the client, passenger and customer screens receive. No document numbers. */

/** Rows per page on the passenger and customer lists. */
export const PAGE_SIZE = 25;

// One row on the Clients page.
export interface ClientRow {
  id: string;
  name: string;
  coordinator?: string;
  phone?: string;
  passengers: number;
  travellingSoon: number;
  documentIssues: number;
}

// One row in a passenger or customer table.
export interface PassengerRow {
  id: string;
  name: string;
  isCustomer: boolean;
  clientId?: string;
  clientName?: string;
  category?: PersonnelCategory;
  nationality?: string;
  phone?: string;
  document: { label?: string; expiresOn?: string; status: PassengerDocStatus };
  /** Visas or permits that have expired or expire soon. */
  entryIssues: number;
  nextTrip?: { departsAt: string; route: string };
  trips: number;
  closed: boolean;
}

// One cell of the Compliance report: the best current document of that kind, or none on file.
export type ComplianceCell = { status: "valid" | "expiring_soon" | "expired" | "not_verified"; expiresOn?: string } | null;
export interface ComplianceRow {
  id: string;
  name: string;
  category?: PersonnelCategory;
  passport: ComplianceCell;
  ghanaCard: ComplianceCell;
  visa: ComplianceCell;
  permit: ComplianceCell;
}

// The client profile page.
export interface ClientDetail {
  id: string;
  name: string;
  createdAt: string;
  coordinator: { name?: string; role?: string; email?: string; phone?: string };
  stats: { active: number; travellingSoon: number; documentIssues: number; closed: number };
  passengers: PassengerRow[];
  compliance: ComplianceRow[];
  upcoming: TripRow[];
  alerts: (Omit<DocumentAlertRow, "status" | "expiresOn"> & { expiresOn?: string; status: PassengerDocStatus })[];
}

// One document on a passenger's page.
export interface DocumentRow {
  id: string;
  type: string;
  uploadedAt: string;
  expiresOn?: string;
  status: DocumentStatus;
}

// One visa or permit on a person's page.
export interface EntryDocumentRow {
  id: string;
  kind: EntryKind;
  label: string;
  numberMasked: string;
  issuedOn?: string;
  expiresOn: string;
  status: EntryStatus;
  hasFile: boolean;
}

// The passenger (or customer) profile page.
export interface PassengerDetail {
  id: string;
  fullName: string;
  isCustomer: boolean;
  client?: { id: string; name: string };
  category?: ClientCategory;
  /** Where they are, from their flights. */
  whereabouts?: Whereabouts;
  dateOfBirth?: string;
  sex?: Sex;
  nationality?: string;
  email?: string;
  phone?: string;
  createdAt: string;
  closed?: { at: string; reason: CloseReason };
  upcoming: TripRow[];
  history: TripRow[];
  documents: DocumentRow[];
  entryDocuments: EntryDocumentRow[];
  /** The viewer is a Staff Admin: they may reopen a closed profile. */
  isStaffAdmin: boolean;
  /** The viewer may delete the profile and its documents (Staff Admin and Staff). */
  canDelete: boolean;
}

// Search and paging for the passenger and customer lists.
export type PersonnelTab = "all" | PersonnelCategory;

export interface PassengerPage {
  rows: PassengerRow[];
  total: number;
  page: number;
  pages: number;
}
