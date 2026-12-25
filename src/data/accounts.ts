import "server-only";
import { cache } from "react";
import { documentSummary, isDocumentIssue, primaryDocument } from "@/domain/accounts";
import { DOCUMENT_TYPE_LABEL, documentStatus } from "@/domain/documents";
import { entryLabel, entryStatus, type EntryKind } from "@/domain/entry-documents";
import { isValidDocumentNumber, tidyDocumentNumber } from "@/domain/mrz";
import { categoryOf, whereabouts } from "@/domain/personnel";
import { toDateOnly } from "@/domain/readiness";
import { createUserClient } from "@/lib/supabase/server";
import { PAGE_SIZE, type ClientDetail, type ClientRow, type ComplianceCell, type PassengerDetail, type PassengerPage, type PassengerRow, type PersonnelTab } from "./account-views";
import { DAY, loadRecords, toTripRow, type PassengerRecord, type Records } from "./records";

/**
 * Data for the Clients, Passengers and Customers screens.
 * Every function checks the "accounts" area first (Staff Admin and Staff only).
 */

// Days ahead that count as "travelling soon", as on the Dashboard.
const SOON_DAYS = 14;

// Ids in the address bar must look like database ids before they reach a query.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isId = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

// Calendar days from today to a departure, counted the same way as on the Trips page.
const daysUntil = (iso: string, today: Date) => Math.round((toDateOnly(iso).getTime() - today.getTime()) / DAY);

// Booked trips from today onwards, soonest first.
function upcomingTrips(data: Records, today: Date, passengerIds: Set<string>) {
  return data.trips
    .filter((t) => passengerIds.has(t.passengerId) && t.status === "booked" && daysUntil(t.departsAt, today) >= 0)
    .sort((a, b) => a.departsAt.localeCompare(b.departsAt));
}

// A person's visas and permits that need attention.
const entryAlerts = (data: Records, today: Date, passengerId: string) =>
  data.entryDocuments
    .filter((e) => e.passengerId === passengerId)
    .map((e) => ({ ...e, status: entryStatus(e, data.entryDocuments, today) }))
    .filter((e) => e.status === "expired" || e.status === "expiring_soon");

// One table row for a passenger: their main document, next trip and trip count.
function toPassengerRow(p: PassengerRecord, data: Records, today: Date): PassengerRow {
  const next = upcomingTrips(data, today, new Set([p.id]))[0];
  return {
    id: p.id,
    name: p.fullName,
    isCustomer: p.accountType === "customer",
    clientId: p.clientId,
    clientName: p.clientName,
    category: categoryOf(p),
    nationality: p.nationality,
    phone: p.phone,
    document: documentSummary(data.documents.filter((d) => d.passengerId === p.id), today, data.rules),
    entryIssues: entryAlerts(data, today, p.id).length,
    nextTrip: next ? { departsAt: next.departsAt, route: next.route } : undefined,
    trips: data.trips.filter((t) => t.passengerId === p.id && t.status !== "cancelled").length,
    closed: Boolean(p.closedAt),
  };
}

// True when the search text appears in any of the given values (case does not matter).
function matches(q: string, ...values: (string | undefined)[]) {
  const needle = q.trim().toLowerCase();
  return !needle || values.some((v) => v?.toLowerCase().includes(needle));
}

// Cuts a list into pages. A page number past the end shows the last page.
function paginate(rows: PassengerRow[], page: number): PassengerPage {
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), total: rows.length, page: current, pages };
}

// ---------- clients ----------

/** The Clients page: every client with its passenger, travel and document counts. */
export async function listClients(q: string): Promise<ClientRow[]> {
  const { data, today } = await loadRecords("accounts");
  return data.clients
    .filter((c) => matches(q, c.name, c.coordinatorName))
    .map((c) => {
      const active = data.passengers.filter((p) => p.clientId === c.id && !p.closedAt);
      const ids = new Set(active.map((p) => p.id));
      const soon = upcomingTrips(data, today, ids).filter((t) => daysUntil(t.departsAt, today) <= SOON_DAYS);
      return {
        id: c.id,
        name: c.name,
        coordinator: c.coordinatorName,
        phone: c.coordinatorPhone,
        passengers: active.length,
        travellingSoon: new Set(soon.map((t) => t.passengerId)).size,
        documentIssues: active.filter((p) => {
          const row = toPassengerRow(p, data, today);
          return isDocumentIssue(row.document.status) || row.entryIssues > 0;
        }).length,
      };
    });
}

/** Names of all clients, for the duplicate warning while registering a new one. */
export async function clientNames(): Promise<{ id: string; name: string }[]> {
  const { data } = await loadRecords("accounts");
  return data.clients.map((c) => ({ id: c.id, name: c.name }));
}

/** The client profile. Null when the id does not exist. Cached so the header and body share one load. */
export const getClient = cache(async (id: string): Promise<ClientDetail | null> => {
  if (!isId(id)) return null;
  const { data, today } = await loadRecords("accounts");
  const client = data.clients.find((c) => c.id === id);
  if (!client) return null;

  const mine = data.passengers.filter((p) => p.clientId === id);
  const active = mine.filter((p) => !p.closedAt);
  const rows = mine.map((p) => toPassengerRow(p, data, today));
  const upcoming = upcomingTrips(data, today, new Set(active.map((p) => p.id))).map((t) => toTripRow(t, data, today));

  // Documents needing attention, worst first: expired, missing, then expiring soon.
  const order = { expired: 0, missing: 1, expiring_soon: 2 } as Record<string, number>;
  const main: ClientDetail["alerts"] = rows
    .filter((r) => !r.closed && isDocumentIssue(r.document.status))
    .map((r) => ({
      id: `${r.id}-main`,
      passengerId: r.id,
      passengerName: r.name,
      account: client.name,
      isCustomer: false,
      documentType: r.document.label ?? "Travel document",
      expiresOn: r.document.expiresOn,
      status: r.document.status,
    }));
  const entries: ClientDetail["alerts"] = active.flatMap((p) =>
    entryAlerts(data, today, p.id).map((e) => ({
      id: e.id,
      passengerId: p.id,
      passengerName: p.fullName,
      account: client.name,
      isCustomer: false,
      documentType: entryLabel(e),
      expiresOn: e.expiresOn,
      status: e.status as "expired" | "expiring_soon",
    })),
  );
  const alerts = [...main, ...entries].sort((a, b) => order[a.status] - order[b.status] || (a.expiresOn ?? "").localeCompare(b.expiresOn ?? ""));

  return {
    id: client.id,
    name: client.name,
    createdAt: client.createdAt,
    coordinator: { name: client.coordinatorName, role: client.coordinatorRole, email: client.coordinatorEmail, phone: client.coordinatorPhone },
    stats: {
      active: active.length,
      travellingSoon: new Set(upcoming.filter((t) => t.daysToDeparture <= SOON_DAYS).map((t) => t.passengerId)).size,
      documentIssues: new Set(alerts.map((a) => a.passengerId)).size,
      closed: mine.length - active.length,
    },
    passengers: rows,
    compliance: active.map((p) => ({
      id: p.id,
      name: p.fullName,
      category: categoryOf(p),
      passport: travelCell(data, today, p.id, "passport"),
      ghanaCard: travelCell(data, today, p.id, "ghana_card"),
      visa: entryCell(data, today, p.id, "visa"),
      permit: entryCell(data, today, p.id, "permit"),
    })),
    upcoming,
    alerts,
  };
});

// ---------- Compliance report ----------

// The person's current passport or Ghana Card, if one is on file.
function travelCell(data: Records, today: Date, passengerId: string, type: "passport" | "ghana_card"): ComplianceCell {
  const doc = primaryDocument(data.documents.filter((d) => d.passengerId === passengerId && d.type === type));
  return doc ? { status: documentStatus(doc, today, data.rules), expiresOn: doc.expiresOn } : null;
}

// The visa or permit of theirs that lasts longest, if any is on file.
function entryCell(data: Records, today: Date, passengerId: string, kind: EntryKind): ComplianceCell {
  const best = data.entryDocuments.filter((e) => e.passengerId === passengerId && e.kind === kind).sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))[0];
  // Judged on its own, so the longest-lasting one is never shown as replaced.
  return best ? { status: entryStatus(best, [], today) as "valid" | "expiring_soon" | "expired", expiresOn: best.expiresOn } : null;
}

// ---------- passengers and customers ----------

/** The Personnel page: everyone, by group, searchable by name, company, nationality or document type. */
export async function listPassengers(q: string, page: number, tab: PersonnelTab): Promise<PassengerPage & { counts: Record<PersonnelTab, number> }> {
  const { data, today } = await loadRecords("accounts");
  const found = data.passengers
    .map((p) => toPassengerRow(p, data, today))
    .filter((r) => matches(q, r.name, r.clientName, r.nationality, r.isCustomer ? "Walk-in" : undefined, r.document.label))
    // Open profiles first, then closed ones.
    .sort((a, b) => Number(a.closed) - Number(b.closed));
  const count = (c: PersonnelTab) => found.filter((r) => r.category === c).length;
  return {
    ...paginate(tab === "all" ? found : found.filter((r) => r.category === tab), page),
    counts: { all: found.length, expatriate: count("expatriate"), local: count("local"), walk_in: count("walk_in") },
  };
}

/**
 * The profile that holds an exact passport or Ghana Card number, for the search box.
 * The database compares the number; it is never read back, and partial numbers find nothing.
 */
export async function findByDocumentNumber(typed: string): Promise<{ id: string; isCustomer: boolean } | null> {
  const { data } = await loadRecords("accounts");
  const supabase = await createUserClient();
  for (const type of ["passport", "ghana_card"] as const) {
    const number = tidyDocumentNumber(type, typed);
    if (!isValidDocumentNumber(type, number)) continue;
    const { data: holder, error } = await supabase.rpc("document_number_holder", { p_type: type, p_number: number });
    if (error) console.error("findByDocumentNumber failed", { code: error.code });
    const person = data.passengers.find((p) => p.id === holder);
    if (person) return { id: person.id, isCustomer: person.accountType === "customer" };
  }
  return null;
}

/** The Customers page: private customers only, searchable by name or phone. */
export async function listCustomers(q: string, page: number): Promise<PassengerPage> {
  const { data, today } = await loadRecords("accounts");
  const rows = data.passengers
    .filter((p) => p.accountType === "customer")
    .map((p) => toPassengerRow(p, data, today))
    .filter((r) => matches(q, r.name, r.phone))
    .sort((a, b) => Number(a.closed) - Number(b.closed));
  return paginate(rows, page);
}

/** One passenger or customer's profile. Null when the id does not exist. */
export const getPassenger = cache(async (id: string): Promise<PassengerDetail | null> => {
  if (!isId(id)) return null;
  const { data, today, staff } = await loadRecords("accounts");
  const p = data.passengers.find((x) => x.id === id);
  if (!p) return null;

  const mine = data.trips.filter((t) => t.passengerId === id);
  const trips = mine.map((t) => toTripRow(t, data, today));
  const group = categoryOf(p);
  return {
    id: p.id,
    fullName: p.fullName,
    isCustomer: p.accountType === "customer",
    client: p.clientId && p.clientName ? { id: p.clientId, name: p.clientName } : undefined,
    category: p.category,
    whereabouts: group && !p.closedAt ? whereabouts(group, mine, today) : undefined,
    dateOfBirth: p.dateOfBirth,
    sex: p.sex,
    nationality: p.nationality,
    email: p.email,
    phone: p.phone,
    createdAt: p.createdAt,
    closed: p.closedAt && p.closedReason ? { at: p.closedAt, reason: p.closedReason } : undefined,
    upcoming: trips.filter((t) => t.status === "booked" && t.daysToDeparture >= 0).sort((a, b) => a.departsAt.localeCompare(b.departsAt)),
    history: trips.filter((t) => t.status !== "booked" || t.daysToDeparture < 0).sort((a, b) => b.departsAt.localeCompare(a.departsAt)),
    documents: data.documents
      .filter((d) => d.passengerId === id)
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
      .map((d) => ({ id: d.id, type: DOCUMENT_TYPE_LABEL[d.type], uploadedAt: d.uploadedAt, expiresOn: d.expiresOn, status: documentStatus(d, today, data.rules) })),
    entryDocuments: data.entryDocuments
      .filter((e) => e.passengerId === id)
      .sort((a, b) => b.expiresOn.localeCompare(a.expiresOn))
      .map((e) => ({ id: e.id, kind: e.kind, label: entryLabel(e), numberMasked: e.numberMasked, issuedOn: e.issuedOn, expiresOn: e.expiresOn, status: entryStatus(e, data.entryDocuments, today), hasFile: e.hasFile })),
    isStaffAdmin: staff.role === "staff_admin",
    canDelete: staff.role === "staff_admin" || staff.role === "staff",
  };
});
