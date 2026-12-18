import "server-only";
import { cache } from "react";
import { z } from "zod";
import type { Area } from "@/domain/auth-policy";
import { assessTrip, overallReadiness, toDateOnly } from "@/domain/readiness";
import { DOCUMENT_TYPE_LABEL, documentStatus } from "@/domain/documents";
import type { Passenger, TravelDocument, Trip } from "@/domain/types";
import { requireStaff } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import type { Dashboard, DocumentAlertRow, TripRow, TripView } from "./views";

/**
 * Data access for the screens. Every function checks the signed-in role on the server first;
 * the queries then run as that staff member, so the database's row-level security applies too.
 * Document numbers are never selected.
 */

// Milliseconds in a day.
const DAY = 86_400_000;

// The raw records the screens are built from.
interface Records {
  passengers: Passenger[];
  documents: TravelDocument[];
  trips: Trip[];
}

// Rows are checked against these shapes so a schema change fails loudly instead of showing wrong data.
const passengerRow = z.object({
  id: z.string(),
  account_type: z.enum(["client", "customer"]),
  full_name: z.string(),
  client: z.object({ name: z.string() }).nullable(),
});
const documentRow = z.object({
  id: z.string(),
  passenger_id: z.string(),
  type: z.enum(["passport", "ghana_card"]),
  expires_on: z.string().nullable(),
  verification: z.enum(["unverified", "verified", "rejected"]),
  uploaded_at: z.string(),
  verified_at: z.string().nullable(),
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

// Turns a Supabase result into checked rows, or a clear error.
function unwrap<T>(label: string, result: { data: unknown; error: { code?: string } | null }, schema: z.ZodType<T>): T[] {
  if (result.error) {
    // Codes only: no personal data in server logs.
    console.error(`${label} query failed`, { code: result.error.code });
    throw new Error(`Unable to load ${label}`);
  }
  return z.array(schema).parse(result.data ?? []);
}

// Checks the role, then loads passengers, documents and trips as the signed-in person.
async function load(area: Area): Promise<{ data: Records; today: Date }> {
  await requireStaff(area);
  const supabase = await createUserClient();
  const today = toDateOnly(new Date().toISOString());

  // Slice 1 data volumes are small. Later slices move counts and filters into SQL with paging.
  const [p, d, t] = await Promise.all([
    supabase.from("passengers").select("id, account_type, full_name, client:clients(name)").is("closed_at", null),
    supabase.from("travel_documents").select("id, passenger_id, type, expires_on, verification, uploaded_at, verified_at"),
    supabase.from("trips").select("id, passenger_id, route, flight, departs_at, arrives_at, domestic, status, name_match, ticket_name"),
  ]);

  // Convert database column names (snake_case) to the app's names (camelCase).
  return {
    today,
    data: {
      passengers: unwrap("passengers", p, passengerRow).map((r) => ({
        id: r.id,
        fullName: r.full_name,
        accountType: r.account_type,
        clientName: r.client?.name,
      })),
      documents: unwrap("documents", d, documentRow).map((r) => ({
        id: r.id,
        passengerId: r.passenger_id,
        type: r.type,
        expiresOn: r.expires_on ?? undefined,
        verification: r.verification,
        uploadedAt: r.uploaded_at,
        verifiedAt: r.verified_at ?? undefined,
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
        ticketName: r.ticket_name ?? undefined,
      })),
    },
  };
}

// "Customer" for private customers, otherwise the client company's name.
function accountOf(p: Passenger) {
  return { account: p.accountType === "customer" ? "Customer" : (p.clientName ?? "Unknown client"), isCustomer: p.accountType === "customer" };
}

// Builds one table row for a trip, including its readiness for booked trips.
function toRow(trip: Trip, data: Records, today: Date): TripRow {
  // A trip whose passenger profile is closed still shows, under the name on record.
  const passenger = data.passengers.find((p) => p.id === trip.passengerId) ?? { id: trip.passengerId, fullName: "Closed profile", accountType: "client" as const };
  const daysToDeparture = Math.round((toDateOnly(trip.departsAt).getTime() - today.getTime()) / DAY);
  const row: TripRow = {
    id: trip.id,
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
  if (trip.status === "booked") {
    const checks = assessTrip(trip, passenger, data.documents);
    row.readiness = { ...overallReadiness(checks), checks, assessedAt: trip.assessedAt };
  }
  return row;
}

// Which trips each filter on the Trips page shows.
const VIEW_FILTER: Record<TripView, (r: TripRow) => boolean> = {
  d3: (r) => r.status === "booked" && r.daysToDeparture >= 0 && r.daysToDeparture <= 3,
  d14: (r) => r.status === "booked" && r.daysToDeparture >= 0 && r.daysToDeparture <= 14,
  upcoming: (r) => r.status === "booked" && r.daysToDeparture >= 0,
  past: (r) => r.status === "completed",
  cancelled: (r) => r.status === "cancelled",
};

// True when a value from the address bar is one of the known filters.
export function isTripView(value: unknown): value is TripView {
  return typeof value === "string" && value in VIEW_FILTER;
}

// Trips for one filter, plus the count for every filter button.
export async function listTrips(view: TripView): Promise<{ rows: TripRow[]; counts: Record<TripView, number> }> {
  const { data, today } = await load("trips");
  const all = data.trips.map((t) => toRow(t, data, today)).sort((a, b) => a.departsAt.localeCompare(b.departsAt));
  const counts = Object.fromEntries(
    (Object.keys(VIEW_FILTER) as TripView[]).map((v) => [v, all.filter(VIEW_FILTER[v]).length]),
  ) as Record<TripView, number>;
  const rows = all.filter(VIEW_FILTER[view]);
  if (view === "past") rows.reverse();
  return { rows, counts };
}

/** Cached per request: the page header and the body share one load. */
export const getDashboard = cache(async (): Promise<Dashboard> => {
  const { data, today } = await load("dashboard");
  const rows = data.trips.map((t) => toRow(t, data, today)).sort((a, b) => a.departsAt.localeCompare(b.departsAt));
  const within = (n: number) => rows.filter((r) => r.status === "booked" && r.daysToDeparture >= 0 && r.daysToDeparture <= n);
  const people = (list: TripRow[]) => new Set(list.map((r) => r.passengerName)).size;
  const in14 = within(14);
  const in3 = within(3);

  // Documents that have expired or expire within 6 months.
  const docRows: DocumentAlertRow[] = [];
  for (const doc of data.documents) {
    const status = documentStatus(doc, today);
    if (status !== "expired" && status !== "expiring_soon") continue;
    const p = data.passengers.find((x) => x.id === doc.passengerId);
    if (!p) continue;
    docRows.push({
      id: doc.id,
      passengerName: p.fullName,
      ...accountOf(p),
      documentType: DOCUMENT_TYPE_LABEL[doc.type],
      expiresOn: doc.expiresOn!,
      status,
    });
  }
  docRows.sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));
  const expired = docRows.filter((d) => d.status === "expired");
  const expiring = docRows.filter((d) => d.status === "expiring_soon");

  // Number of document problems per client company.
  const issues = new Map<string, number>();
  for (const d of docRows) if (!d.isCustomer) issues.set(d.account, (issues.get(d.account) ?? 0) + 1);

  // Uploads still waiting for a staff member to verify them, newest first.
  const waitingVerification = data.documents
    .filter((d) => d.verification === "unverified")
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
    .map((d) => {
      const p = data.passengers.find((x) => x.id === d.passengerId);
      if (!p) return null;
      return { id: d.id, title: `${DOCUMENT_TYPE_LABEL[d.type]}, ${p.fullName}`, account: accountOf(p).account, uploadedAt: d.uploadedAt };
    })
    .filter((x) => x !== null);

  // Totals for the summary tiles, plus the table rows.
  return {
    today: today.toISOString(),
    passengersOnFile: {
      total: data.passengers.length,
      clientPassengers: data.passengers.filter((p) => p.accountType === "client").length,
      customers: data.passengers.filter((p) => p.accountType === "customer").length,
    },
    expired: {
      total: expired.length,
      passports: expired.filter((d) => d.documentType === "Passport").length,
      ghanaCards: expired.filter((d) => d.documentType === "Ghana Card").length,
    },
    expiringSoon: { total: expiring.length, people: new Set(expiring.map((d) => d.passengerName)).size },
    within14: { passengers: people(in14), journeys: in14.length },
    within3: { passengers: people(in3), journeys: in3.length },
    notReadyWithin14: in14.filter((r) => r.readiness?.key === "not_ready").length,
    upcoming: in14,
    documentAlerts: docRows,
    clientsWithIssues: [...issues].map(([client, n]) => ({ client, issues: n })).sort((a, b) => b.issues - a.issues),
    waitingVerification,
  };
});
