import "server-only";
import { cache } from "react";
import { DOCUMENT_TYPE_LABEL, documentStatus } from "@/domain/documents";
import { entryLabel, entryStatus } from "@/domain/entry-documents";
import { categoryOf, whereabouts } from "@/domain/personnel";
import { accountOf, loadRecords, toTripRow, type Records } from "./records";
import type { Dashboard, DocumentAlertRow, PersonnelStatusRow, TripRow, TripScope, TripView } from "./views";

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
  // Nothing marks a trip as completed yet, so a booked trip counts as past once its departure day is over.
  past: (r) => r.status === "completed" || (r.status === "booked" && r.daysToDeparture < 0),
  cancelled: (r) => r.status === "cancelled",
};

// True when a value from the address bar is one of the known filters.
export function isTripView(value: unknown): value is TripView {
  return typeof value === "string" && value in VIEW_FILTER;
}

const inScope = (scope: TripScope) => (r: TripRow) => scope === "all" || (scope === "local") === r.domestic;

export const isTripScope = (value: unknown): value is TripScope => value === "all" || value === "international" || value === "local";

// Trips for one filter, plus the count for every filter button.
export async function listTrips(view: TripView, scope: TripScope): Promise<{ rows: TripRow[]; counts: Record<TripView, number>; scopeCounts: Record<TripScope, number> }> {
  const { data, today } = await loadRecords("trips");
  const everything = data.trips.map((t) => toTripRow(t, data, today)).sort((a, b) => a.departsAt.localeCompare(b.departsAt));
  const all = everything.filter(inScope(scope));
  const counts = Object.fromEntries(
    (Object.keys(VIEW_FILTER) as TripView[]).map((v) => [v, all.filter(VIEW_FILTER[v]).length]),
  ) as Record<TripView, number>;
  const rows = all.filter(VIEW_FILTER[view]);
  if (view === "past") rows.reverse();
  const inView = everything.filter(VIEW_FILTER[view]);
  const scopeCounts = { all: inView.length, international: inView.filter(inScope("international")).length, local: inView.filter(inScope("local")).length };
  return { rows, counts, scopeCounts };
}

/** Cached per request: the page header and the body share one load. */
export const getDashboard = cache(async (): Promise<Dashboard> => {
  const { data: everything, today } = await loadRecords("dashboard");
  const data = openOnly(everything);
  const rows = everything.trips.map((t) => toTripRow(t, everything, today)).sort((a, b) => a.departsAt.localeCompare(b.departsAt));
  const within = (n: number) => rows.filter((r) => r.status === "booked" && r.daysToDeparture >= 0 && r.daysToDeparture <= n);
  const people = (list: { passengerId: string }[]) => new Set(list.map((r) => r.passengerId)).size;
  const in14 = within(14);
  const in3 = within(3);

  // Documents, visas and permits that have expired or expire soon.
  const docRows: DocumentAlertRow[] = [];
  for (const doc of data.documents) {
    const status = documentStatus(doc, today, data.rules);
    if (status !== "expired" && status !== "expiring_soon") continue;
    const p = data.passengers.find((x) => x.id === doc.passengerId);
    if (!p) continue;
    docRows.push({
      id: doc.id,
      passengerId: p.id,
      passengerName: p.fullName,
      ...accountOf(p),
      documentType: DOCUMENT_TYPE_LABEL[doc.type],
      expiresOn: doc.expiresOn!,
      status,
    });
  }
  for (const doc of data.entryDocuments) {
    const status = entryStatus(doc, data.entryDocuments, today);
    if (status !== "expired" && status !== "expiring_soon") continue;
    const p = data.passengers.find((x) => x.id === doc.passengerId);
    if (p) docRows.push({ id: doc.id, passengerId: p.id, passengerName: p.fullName, ...accountOf(p), documentType: entryLabel(doc), expiresOn: doc.expiresOn, status });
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

  // Where everyone is, from their flights.
  const personnel: PersonnelStatusRow[] = data.passengers.flatMap((p) => {
    const category = categoryOf(p);
    if (!category) return [];
    return [{ id: p.id, name: p.fullName, company: accountOf(p).account, category, ...whereabouts(category, data.trips.filter((t) => t.passengerId === p.id), today) }];
  });
  const inGroup = (c: PersonnelStatusRow["category"]) => personnel.filter((p) => p.category === c).length;

  // Totals for the summary tiles, plus the table rows.
  return {
    today: today.toISOString(),
    passengersOnFile: {
      total: data.passengers.length,
      expatriate: inGroup("expatriate"),
      local: inGroup("local"),
      walk_in: inGroup("walk_in"),
    },
    uncategorised: data.passengers.length - personnel.length,
    personnel,
    expired: {
      total: expired.length,
      people: people(expired),
    },
    expiringSoon: { total: expiring.length, people: people(expiring) },
    within14: { passengers: people(in14), journeys: in14.length },
    within3: { passengers: people(in3), journeys: in3.length },
    notReadyWithin14: in14.filter((r) => r.readiness?.key === "not_ready").length,
    upcoming: in14,
    documentAlerts: docRows,
    clientsWithIssues: [...issues].map(([client, n]) => ({ client, issues: n })).sort((a, b) => b.issues - a.issues),
    waitingVerification,
  };
});
