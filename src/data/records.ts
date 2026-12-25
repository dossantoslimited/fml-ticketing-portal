import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { Area } from "@/domain/auth-policy";
import type { CloseReason, Sex } from "@/domain/accounts";
import { assessTrip, overallReadiness, toDateOnly } from "@/domain/readiness";
import { categoryOf, type ClientCategory, type PersonnelCategory } from "@/domain/personnel";
import type { EntryDocument } from "@/domain/entry-documents";
import type { AgencyRules } from "@/domain/rules";
import type { Passenger, TravelDocument, Trip } from "@/domain/types";
import { requireStaff, type Staff } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { getAgencyRules } from "./rules";
import type { TripRow } from "./views";

/**
 * Loads the raw records every screen is built from. Each loader checks the signed-in role on the
 * server first; the queries then run as that staff member, so row-level security applies too.
 * Full document numbers are never selected; only the masked copy (for example G38•••75).
 *
 * Data volumes are still small, so whole tables are loaded and filtered in memory.
 * When the agency has thousands of passengers, move the filters and paging into SQL.
 */

// Milliseconds in a day.
export const DAY = 86_400_000;

// A passenger with everything the account screens show.
export interface PassengerRecord extends Passenger {
  clientId?: string;
  dateOfBirth?: string;
  sex?: Sex;
  nationality?: string;
  email?: string;
  phone?: string;
  createdAt: string;
  closedAt?: string;
  closedReason?: CloseReason;
}

// A client company.
export interface ClientRecord {
  id: string;
  name: string;
  coordinatorName?: string;
  coordinatorRole?: string;
  coordinatorEmail?: string;
  coordinatorPhone?: string;
  createdAt: string;
}

// A travel document with the details the Documents screens show.
export interface DocumentRecord extends TravelDocument {
  numberMasked?: string;
  nameOnDocument?: string;
  issuedOn?: string;
  supersededAt?: string;
}

// A visa or permit, with a masked number.
export interface EntryRecord extends EntryDocument {
  numberMasked: string;
  issuedOn?: string;
  hasFile: boolean;
  createdAt: string;
}

// Everything loaded for one request.
export interface Records {
  clients: ClientRecord[];
  passengers: PassengerRecord[];
  /** Current documents only. Readiness and alerts use these. */
  documents: DocumentRecord[];
  /** Documents replaced by a newer one of the same type, kept for the record. */
  superseded: DocumentRecord[];
  /** Visas and permits, including old ones that a renewal replaced. */
  entryDocuments: EntryRecord[];
  trips: Trip[];
  /** Agency rules from Settings: passport validity and expiry warnings. */
  rules: AgencyRules;
}

// Rows are checked against these shapes so a schema change fails loudly instead of showing wrong data.
const clientRow = z.object({
  id: z.string(),
  name: z.string(),
  coordinator_name: z.string().nullable(),
  coordinator_role: z.string().nullable(),
  coordinator_email: z.string().nullable(),
  coordinator_phone: z.string().nullable(),
  created_at: z.string(),
});
const passengerRow = z.object({
  id: z.string(),
  account_type: z.enum(["client", "customer"]),
  client_id: z.string().nullable(),
  category: z.enum(["expatriate", "local"]).nullable(),
  full_name: z.string(),
  date_of_birth: z.string().nullable(),
  sex: z.enum(["F", "M", "X"]).nullable(),
  nationality: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  created_at: z.string(),
  closed_at: z.string().nullable(),
  closed_reason: z.enum(["changed_employer", "left_company", "requested_by_client", "other"]).nullable(),
});
const documentRow = z.object({
  id: z.string(),
  passenger_id: z.string(),
  type: z.enum(["passport", "ghana_card"]),
  expires_on: z.string().nullable(),
  verification: z.enum(["unverified", "verified", "rejected"]),
  uploaded_at: z.string(),
  verified_at: z.string().nullable(),
  number_masked: z.string().nullable(),
  name_on_document: z.string().nullable(),
  issued_on: z.string().nullable(),
  superseded_at: z.string().nullable(),
});
const entryRow = z.object({
  id: z.string(),
  passenger_id: z.string(),
  kind: z.enum(["visa", "permit"]),
  country: z.string().nullable(),
  permit_type: z.enum(["work", "residence"]).nullable(),
  number_masked: z.string(),
  issued_on: z.string().nullable(),
  expires_on: z.string(),
  storage_path: z.string().nullable(),
  created_at: z.string(),
});
const tripRow = z.object({
  id: z.string(),
  passenger_id: z.string(),
  route: z.string(),
  flight: z.string(),
  departs_at: z.string(),
  arrives_at: z.string(),
  domestic: z.boolean(),
  status: z.enum(["booked", "completed", "cancelled"]),
  name_match: z.enum(["match", "mismatch", "not_checked"]),
  ticket_name: z.string().nullable(),
});

// Columns to read. Kept next to the shapes above so the two stay in step.
const CLIENT_COLUMNS = "id, name, coordinator_name, coordinator_role, coordinator_email, coordinator_phone, created_at";
const PASSENGER_COLUMNS = "id, account_type, client_id, category, full_name, date_of_birth, sex, nationality, email, phone, created_at, closed_at, closed_reason";
const DOCUMENT_COLUMNS = "id, passenger_id, type, expires_on, verification, uploaded_at, verified_at, number_masked, name_on_document, issued_on, superseded_at";
const ENTRY_COLUMNS = "id, passenger_id, kind, country, permit_type, number_masked, issued_on, expires_on, storage_path, created_at";
const TRIP_COLUMNS = "id, passenger_id, route, flight, departs_at, arrives_at, domestic, status, name_match, ticket_name";

// Turns a Supabase result into checked rows, or a clear error.
function unwrap<T>(label: string, result: { data: unknown; error: { code?: string } | null }, schema: z.ZodType<T>): T[] {
  if (result.error) {
    // Codes only: no personal data in server logs.
    console.error(`${label} query failed`, { code: result.error.code });
    throw new Error(`Unable to load ${label}`);
  }
  return z.array(schema).parse(result.data ?? []);
}

// Null from the database becomes "not set" in the app.
const opt = <T,>(value: T | null) => value ?? undefined;

/**
 * Checks the role for `area`, then loads every client, passenger, document and trip.
 * Closed passenger profiles are included; screens that count active passengers filter them out.
 * Cached per request, so several parts of one page share a single load.
 */
export const loadRecords = cache(async (area: Area): Promise<{ data: Records; today: Date; staff: Staff }> => {
  const staff = await requireStaff(area);
  const supabase = await createUserClient();
  const today = toDateOnly(new Date().toISOString());

  const [c, p, d, e, t, saved] = await Promise.all([
    supabase.from("clients").select(CLIENT_COLUMNS).order("name"),
    supabase.from("passengers").select(PASSENGER_COLUMNS).order("full_name"),
    supabase.from("travel_documents").select(DOCUMENT_COLUMNS),
    supabase.from("entry_documents").select(ENTRY_COLUMNS),
    supabase.from("trips").select(TRIP_COLUMNS),
    getAgencyRules(),
  ]);

  // Convert database column names (snake_case) to the app's names (camelCase).
  const clients = unwrap("clients", c, clientRow).map((r) => ({
    id: r.id,
    name: r.name,
    coordinatorName: opt(r.coordinator_name),
    coordinatorRole: opt(r.coordinator_role),
    coordinatorEmail: opt(r.coordinator_email),
    coordinatorPhone: opt(r.coordinator_phone),
    createdAt: r.created_at,
  }));
  const clientName = new Map(clients.map((x) => [x.id, x.name]));
  const documents: DocumentRecord[] = unwrap("documents", d, documentRow).map((r) => ({
    id: r.id,
    passengerId: r.passenger_id,
    type: r.type,
    expiresOn: opt(r.expires_on),
    verification: r.verification,
    uploadedAt: r.uploaded_at,
    verifiedAt: opt(r.verified_at),
    numberMasked: opt(r.number_masked),
    nameOnDocument: opt(r.name_on_document),
    issuedOn: opt(r.issued_on),
    supersededAt: opt(r.superseded_at),
  }));

  return {
    today,
    staff,
    data: {
      rules: saved.rules,
      clients,
      passengers: unwrap("passengers", p, passengerRow).map((r) => ({
        id: r.id,
        fullName: r.full_name,
        accountType: r.account_type,
        clientId: opt(r.client_id),
        category: opt<ClientCategory>(r.category),
        clientName: r.client_id ? clientName.get(r.client_id) : undefined,
        dateOfBirth: opt(r.date_of_birth),
        sex: opt(r.sex),
        nationality: opt(r.nationality),
        email: opt(r.email),
        phone: opt(r.phone),
        createdAt: r.created_at,
        closedAt: opt(r.closed_at),
        closedReason: opt(r.closed_reason),
      })),
      documents: documents.filter((x) => !x.supersededAt),
      superseded: documents.filter((x) => x.supersededAt),
      entryDocuments: unwrap("visas and permits", e, entryRow).map((r) => ({
        id: r.id,
        passengerId: r.passenger_id,
        kind: r.kind,
        country: opt(r.country),
        permitType: opt(r.permit_type),
        numberMasked: r.number_masked,
        issuedOn: opt(r.issued_on),
        expiresOn: r.expires_on,
        hasFile: Boolean(r.storage_path),
        createdAt: r.created_at,
      })),
      trips: unwrap("trips", t, tripRow).map((r) => ({
        id: r.id,
        passengerId: r.passenger_id,
        route: r.route,
        flight: r.flight,
        departsAt: r.departs_at,
        arrivesAt: r.arrives_at,
        domestic: r.domestic,
        status: r.status,
        nameMatch: r.name_match,
        ticketName: opt(r.ticket_name),
      })),
    },
  };
});

// "Walk-in" for private customers, otherwise the client company's name.
export function accountOf(p: Passenger): { account: string; isCustomer: boolean; category?: PersonnelCategory } {
  return { category: categoryOf(p), account: p.accountType === "customer" ? "Walk-in" : (p.clientName ?? "Unknown client"), isCustomer: p.accountType === "customer" };
}

// Builds one table row for a trip, including its readiness for booked trips.
export function toTripRow(trip: Trip, data: Records, today: Date): TripRow {
  const passenger = data.passengers.find((p) => p.id === trip.passengerId) ?? { id: trip.passengerId, fullName: "Unknown passenger", accountType: "client" as const };
  const daysToDeparture = Math.round((toDateOnly(trip.departsAt).getTime() - today.getTime()) / DAY);
  const row: TripRow = {
    id: trip.id,
    passengerId: passenger.id,
    passengerName: passenger.fullName,
    ...accountOf(passenger),
    route: trip.route,
    domestic: trip.domestic,
    flight: trip.flight,
    departsAt: trip.departsAt,
    arrivesAt: trip.arrivesAt,
    daysToDeparture,
    status: trip.status,
  };
  // Readiness matters before departure; a trip that has left no longer needs it.
  if (trip.status === "booked" && daysToDeparture >= 0) {
    const checks = assessTrip(trip, passenger, data.documents, data.rules);
    row.readiness = { ...overallReadiness(checks), checks, assessedAt: trip.assessedAt };
  }
  return row;
}
