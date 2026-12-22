import "server-only";
import { isDocumentIssue } from "@/domain/accounts";
import { addMonths, toDateOnly } from "@/domain/readiness";
import { documentStatus } from "@/domain/documents";
import type { DocumentList, DocumentListRow, DocumentTab, ExpiryBand, IntakeChoices, IntakePerson } from "./document-views";
import { accountOf, loadRecords, type DocumentRecord, type PassengerRecord } from "./records";

/**
 * Data for the Documents and Document intake screens.
 * Every function checks the "documents" area first (Staff Admin and Staff only).
 */

// Which expiry band a date falls in, or none if it is more than 9 months away.
function bandOf(expiresOn: string | undefined, today: Date): ExpiryBand | undefined {
  if (!expiresOn) return undefined;
  const expiry = toDateOnly(expiresOn);
  if (expiry < today) return "expired";
  for (const months of [1, 3, 6, 9] as const) if (expiry < addMonths(today, months)) return String(months) as ExpiryBand;
  return undefined;
}

/** The Documents page: current documents of open profiles, or superseded ones, with expiry counts. */
export async function listDocuments(tab: DocumentTab, band: ExpiryBand | undefined): Promise<DocumentList> {
  const { data, today } = await loadRecords("documents");
  const people = new Map(data.passengers.map((p) => [p.id, p]));

  const toRow = (d: DocumentRecord, p: PassengerRecord): DocumentListRow => ({
    id: d.id,
    passengerId: p.id,
    holder: p.fullName,
    ...accountOf(p),
    type: d.type,
    numberMasked: d.numberMasked,
    expiresOn: d.expiresOn,
    status: d.supersededAt ? "superseded" : documentStatus(d, today, data.rules),
    band: d.supersededAt ? undefined : bandOf(d.expiresOn, today),
    supersededAt: d.supersededAt,
  });

  // Current documents of people whose profile is open.
  const current = data.documents.flatMap((d) => {
    const p = people.get(d.passengerId);
    return p && !p.closedAt ? [toRow(d, p)] : [];
  });

  const bandCounts = { expired: 0, "1": 0, "3": 0, "6": 0, "9": 0 } satisfies Record<ExpiryBand, number>;
  for (const r of current) if (r.band) bandCounts[r.band] += 1;
  const needsAction = (r: DocumentListRow) => r.status !== "superseded" && (isDocumentIssue(r.status) || r.status === "not_verified");

  let rows: DocumentListRow[];
  if (tab === "superseded") {
    rows = data.superseded.flatMap((d) => {
      const p = people.get(d.passengerId);
      return p ? [toRow(d, p)] : [];
    });
    rows.sort((a, b) => (b.supersededAt ?? "").localeCompare(a.supersededAt ?? ""));
  } else {
    rows = current.filter((r) => (tab === "action" ? needsAction(r) : r.type === tab)).filter((r) => !band || r.band === band);
    // Soonest expiry first; documents without a date last.
    rows.sort((a, b) => (a.expiresOn ?? "9999").localeCompare(b.expiresOn ?? "9999") || a.holder.localeCompare(b.holder));
  }

  return { rows, bandCounts, actionCount: current.filter(needsAction).length };
}

/** The upload screen: clients with their open passengers, and open customers, by name. */
export async function intakeChoices(): Promise<IntakeChoices> {
  const { data } = await loadRecords("documents");
  const open = data.passengers.filter((p) => !p.closedAt);
  const person = (p: PassengerRecord): IntakePerson => ({ id: p.id, name: p.fullName, clientId: p.clientId, dateOfBirth: p.dateOfBirth, sex: p.sex, nationality: p.nationality });
  return {
    clients: data.clients.map((c) => ({ id: c.id, name: c.name, passengers: open.filter((p) => p.clientId === c.id).map(person) })),
    customers: open.filter((p) => p.accountType === "customer").map(person),
  };
}
