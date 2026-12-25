"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MAX_BATCH } from "@/domain/itinerary";
import { flightOf, isDomestic, routeOf, segmentProblems, tidyFlight, toStoredTime, type Segment } from "@/domain/trips";
import { requireStaff } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { logActivity } from "@/server/activity-log";
import type { TripFormState } from "./form-state";

/**
 * Adding, changing and cancelling trips. Like every save: checks the role, checks every field on
 * the server, writes as the signed-in staff member (so the database's rules apply), and logs it
 * without personal details. Whether the ticket name matches the document is decided by the database.
 */

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
const id = z.uuid();

// The segments arrive as JSON from the form; anything else is refused.
const segmentsSchema = z
  .array(z.object({ flight: z.string().max(12), from: z.string().max(3), to: z.string().max(3), departs: z.string().max(16), arrives: z.string().max(16) }))
  .max(20);

// Reads and checks the flights and ticket name. Returns the columns to save, or the problems.
function readTripForm(form: FormData): { problems: TripFormState } | { row: Record<string, unknown>; segments: Segment[] } {
  let parsed: Segment[];
  try {
    parsed = segmentsSchema.parse(JSON.parse(text(form, "segments") || "[]"));
  } catch {
    return { problems: { error: "The flights could not be read. Reload the page and try again." } };
  }
  return buildTrip(parsed, text(form, "ticketName"));
}

// Checks one trip's flights and ticket name, and turns them into the columns to save.
function buildTrip(parsed: Segment[], rawTicketName: string): { problems: TripFormState } | { row: Record<string, unknown>; segments: Segment[] } {
  const segments = parsed.map((s) => ({ ...s, flight: tidyFlight(s.flight), from: s.from.toUpperCase(), to: s.to.toUpperCase() }));
  const fields = segmentProblems(segments);
  const ticketName = rawTicketName.trim().replace(/\s+/g, " ").toUpperCase();
  if (ticketName && (ticketName.length < 2 || ticketName.length > 160)) fields.ticketName = "Enter the name exactly as on the ticket.";
  if (Object.keys(fields).length) return { problems: { fields } };

  return {
    segments,
    row: {
      route: routeOf(segments).slice(0, 80),
      flight: flightOf(segments).slice(0, 80),
      departs_at: toStoredTime(segments[0].departs),
      arrives_at: toStoredTime(segments[segments.length - 1].arrives),
      domestic: isDomestic(segments),
      ticket_name: ticketName || null,
      segments,
    },
  };
}

// Logs the error code only and turns it into a message.
function saveFailed(step: string, error: { code?: string } | null): TripFormState {
  console.error(`${step} failed`, { code: error?.code });
  if (error?.code === "42501") return { error: "This trip could not be saved. The profile may be closed, or you may not have permission." };
  if (error?.code === "23514") return { error: "Some details were not accepted. Check the flights and try again." };
  if (error?.code === "23503") return { fields: { passengerId: "This person could not be found." } };
  return { error: "The trip could not be saved. Check your connection, then try again." };
}

// Where to go after saving: the passenger's profile, or the Trips page.
const backTo = (form: FormData, passengerId: string) => (text(form, "returnTo") === "profile" ? `/passengers/${passengerId}` : "/trips?view=upcoming");

/** Save a new booked trip. */
export async function createTrip(_previous: TripFormState, form: FormData): Promise<TripFormState> {
  const staff = await requireStaff("trips");
  const passengerId = text(form, "passengerId");
  if (!id.safeParse(passengerId).success) return { fields: { passengerId: "Choose who is travelling." } };

  const read = readTripForm(form);
  if ("problems" in read) return read.problems;

  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("trips")
    .insert({ passenger_id: passengerId, ...read.row })
    .select("id")
    .single();
  if (error || !data) return saveFailed("createTrip", error);

  await logActivity({ action: "trip.added", actor: staff.userId, subjectType: "trip", subjectId: data.id, detail: { segments: read.segments.length, domestic: isDomestic(read.segments) } });
  redirect(backTo(form, passengerId));
}

/** Change a booked trip's flights or ticket name. The trip id is bound by the page. */
export async function updateTrip(tripId: string, _previous: TripFormState, form: FormData): Promise<TripFormState> {
  const staff = await requireStaff("trips");
  if (!id.safeParse(tripId).success) return { error: "This trip could not be found." };

  const read = readTripForm(form);
  if ("problems" in read) return read.problems;

  const supabase = await createUserClient();
  const { data, error } = await supabase.from("trips").update(read.row).eq("id", tripId).eq("status", "booked").select("passenger_id");
  if (error) return saveFailed("updateTrip", error);
  // No row changed: the trip does not exist, or is no longer booked.
  if (!data?.length) return { error: "This trip can no longer be changed. It may have been cancelled." };

  await logActivity({ action: "trip.changed", actor: staff.userId, subjectType: "trip", subjectId: tripId, detail: { segments: read.segments.length } });
  redirect(backTo(form, data[0].passenger_id));
}

const reason = z.enum(["client_cancelled", "rebooked", "visa_refused", "other"]);

/** Cancel a booked trip, with a reason. It stays on record as cancelled. */
export async function cancelTrip(tripId: string, _previous: TripFormState, form: FormData): Promise<TripFormState> {
  const staff = await requireStaff("trips");
  if (!id.safeParse(tripId).success) return { error: "This trip could not be found." };
  const why = reason.safeParse(text(form, "reason"));
  if (!why.success) return { fields: { reason: "Choose why the trip is cancelled." } };

  const supabase = await createUserClient();
  const { data, error } = await supabase
    .from("trips")
    .update({ status: "cancelled", cancel_reason: why.data })
    .eq("id", tripId)
    .eq("status", "booked")
    .select("passenger_id");
  if (error) return saveFailed("cancelTrip", error);
  if (!data?.length) return { error: "This trip can no longer be cancelled. It may already be cancelled." };

  await logActivity({ action: "trip.cancelled", actor: staff.userId, subjectType: "trip", subjectId: tripId, detail: { reason: why.data } });
  redirect(backTo(form, data[0].passenger_id));
}

// One itinerary from a batch: who it is for, and its trips of flights, after staff checked them.
const bookingSchema = z.object({
  key: z.string().max(400),
  passengerId: id,
  ticketName: z.string().max(160),
  trips: z.array(segmentsSchema.min(1)).min(1).max(6),
});

/** What happened to one itinerary. `fields` is keyed "trip.flight.field", for example "0.1.arrives". */
export type BookingResult = { key: string; saved: number } | { key: string; error: string; fields?: Record<string, string> };

/**
 * Save the trips read from a batch of itinerary PDFs. Each itinerary stands alone: its trips are saved
 * together or not at all, and a problem with one does not stop the others.
 */
export async function importBookings(input: unknown): Promise<BookingResult[]> {
  const staff = await requireStaff("imports");
  const parsed = z.array(bookingSchema).min(1).max(MAX_BATCH).safeParse(input);
  if (!parsed.success) return [];

  const supabase = await createUserClient();
  const results: BookingResult[] = [];
  // One after the other, so the same itinerary uploaded twice in a batch is caught the second time.
  for (const booking of parsed.data) results.push(await saveBooking(supabase, staff.userId, booking));
  refresh();
  return results;
}

async function saveBooking(supabase: Awaited<ReturnType<typeof createUserClient>>, actor: string, booking: z.infer<typeof bookingSchema>): Promise<BookingResult> {
  const { key, passengerId } = booking;
  const rows: { passenger_id: string; departs_at: string; flight: string }[] = [];
  const fields: Record<string, string> = {};
  booking.trips.forEach((segments, t) => {
    const built = buildTrip(segments, booking.ticketName);
    if ("problems" in built) for (const [k, v] of Object.entries(built.problems.fields ?? {})) fields[`${t}.${k}`] = v;
    else rows.push({ ...(built.row as { departs_at: string; flight: string }), passenger_id: passengerId });
  });
  if (Object.keys(fields).length) return { key, error: "Some flights need fixing. Check the boxes marked in red.", fields };

  // The same first flight at the same time, for the same person, is the same trip.
  const { data: onFile, error: lookError } = await supabase.from("trips").select("departs_at, flight").eq("passenger_id", passengerId).eq("status", "booked").in("departs_at", rows.map((r) => r.departs_at));
  if (lookError) return { key, error: saveFailed("importBookings", lookError).error ?? "This could not be saved." };
  const first = (flight: string) => flight.split(",")[0].trim();
  const duplicates = rows.flatMap((r, t) => ((onFile ?? []).some((f) => Date.parse(f.departs_at) === Date.parse(r.departs_at) && first(f.flight) === first(r.flight)) ? [t + 1] : []));
  if (duplicates.length) return { key, error: `Already on file for this person: trip ${duplicates.join(" and ")}. Nothing from this file was saved.` };

  const { data, error } = await supabase.from("trips").insert(rows).select("id");
  if (error || !data) return { key, error: saveFailed("importBookings", error).error ?? "This could not be saved." };
  for (const trip of data) await logActivity({ action: "trip.imported", actor, subjectType: "trip", subjectId: trip.id, detail: { from: "itinerary" } });
  return { key, saved: data.length };
}
