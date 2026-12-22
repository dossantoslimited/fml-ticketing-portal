import "server-only";
import { z } from "zod";
import { fallbackSegments } from "@/domain/trips";
import { createUserClient } from "@/lib/supabase/server";
import type { TripChoices, TripDetail, TripPerson } from "./trip-views";
import { loadRecords, type PassengerRecord } from "./records";

/** The New trip form: clients with their open passengers, and open customers, with current documents. */
export async function tripChoices(): Promise<TripChoices> {
  const { data } = await loadRecords("trips");
  const open = data.passengers.filter((p) => !p.closedAt);
  const person = (p: PassengerRecord): TripPerson => ({
    id: p.id,
    name: p.fullName,
    // Only what the checks need; no names or numbers from the documents.
    documents: data.documents
      .filter((d) => d.passengerId === p.id)
      .map((d) => ({ id: d.id, passengerId: d.passengerId, type: d.type, expiresOn: d.expiresOn, verification: d.verification, uploadedAt: d.uploadedAt, verifiedAt: d.verifiedAt })),
  });
  return {
    clients: data.clients.map((c) => ({ id: c.id, name: c.name, passengers: open.filter((p) => p.clientId === c.id).map(person) })),
    customers: open.filter((p) => p.accountType === "customer").map(person),
    passportMinMonths: data.rules.passportMinMonths,
  };
}

// Stored flights, checked before use.
const segmentsRow = z.array(z.object({ flight: z.string(), from: z.string(), to: z.string(), departs: z.string(), arrives: z.string() }));

/** One trip, for the Change trip page. Null if it does not exist or cannot be read. */
export async function getTrip(tripId: string): Promise<TripDetail | null> {
  const { data } = await loadRecords("trips");
  const trip = data.trips.find((t) => t.id === tripId);
  const passenger = trip && data.passengers.find((p) => p.id === trip.passengerId);
  if (!trip || !passenger) return null;

  // Flights and ticket name are only needed here, so they are read for this trip alone.
  const supabase = await createUserClient();
  const { data: row, error } = await supabase.from("trips").select("segments, ticket_name, cancel_reason").eq("id", tripId).maybeSingle();
  if (error) {
    console.error("getTrip failed", { code: error.code });
    throw new Error("Unable to load the trip");
  }
  const stored = segmentsRow.safeParse(row?.segments);
  return {
    id: trip.id,
    status: trip.status,
    route: trip.route,
    departsAt: trip.departsAt,
    cancelReason: row?.cancel_reason ?? undefined,
    ticketName: row?.ticket_name ?? "",
    segments: stored.success && stored.data.length ? stored.data : fallbackSegments(trip),
    person: {
      id: passenger.id,
      name: passenger.fullName,
      isCustomer: passenger.accountType === "customer",
      clientName: passenger.clientName,
      documents: data.documents
        .filter((d) => d.passengerId === passenger.id)
        .map((d) => ({ id: d.id, passengerId: d.passengerId, type: d.type, expiresOn: d.expiresOn, verification: d.verification, uploadedAt: d.uploadedAt, verifiedAt: d.verifiedAt })),
    },
  };
}
