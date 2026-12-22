import "server-only";
import { cache } from "react";
import { DOCUMENT_TYPE_LABEL, documentStatus } from "@/domain/documents";
import { accountOf, loadRecords, toTripRow, type Records } from "./records";
import type { Dashboard, DocumentAlertRow, TripRow, TripView } from "./views";

/**
 * Data for the Dashboard and Trips screens. Loading and role checks live in records.ts.
 */

// Only open profiles count on the Dashboard; closed ones stay visible on their trips.
const openOnly = (data: Records): Records => ({ ...data, passengers: data.passengers.filter((p) => !p.closedAt) });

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
  const { data, today } = await loadRecords("trips");
  const all = data.trips.map((t) => toTripRow(t, data, today)).sort((a, b) => a.departsAt.localeCompare(b.departsAt));
  const counts = Object.fromEntries(
    (Object.keys(VIEW_FILTER) as TripView[]).map((v) => [v, all.filter(VIEW_FILTER[v]).length]),
  ) as Record<TripView, number>;
  const rows = all.filter(VIEW_FILTER[view]);
  if (view === "past") rows.reverse();
  return { rows, counts };
}

/** Cached per request: the page header and the body share one load. */
export const getDashboard = cache(async (): Promise<Dashboard> => {
  const { data: everything, today } = await loadRecords("dashboard");
  const data = openOnly(everything);
  const rows = everything.trips.map((t) => toTripRow(t, everything, today)).sort((a, b) => a.departsAt.localeCompare(b.departsAt));
  const within = (n: number) => rows.filter((r) => r.status === "booked" && r.daysToDeparture >= 0 && r.daysToDeparture <= n);
  const people = (list: TripRow[]) => new Set(list.map((r) => r.passengerName)).size;
  const in14 = within(14);
  const in3 = within(3);

  // Documents that have expired or expire within 6 months.
  const docRows: DocumentAlertRow[] = [];
  for (const doc of data.documents) {
    const status = documentStatus(doc, today, data.rules);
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
