/**
 * Rules for entering a trip: its flight segments, the route and flight text shown in tables,
 * and whether the whole journey stays inside Ghana.
 */

/** One leg of a journey. Times are local, as printed on the ticket (yyyy-mm-ddThh:mm). */
export interface Segment {
  flight: string;
  from: string;
  to: string;
  departs: string;
  arrives: string;
}

/** At most this many legs in one trip. */
export const MAX_SEGMENTS = 8;

/** Airports in Ghana. A trip that only uses these is domestic (a Ghana Card is enough). */
export const GHANA_AIRPORTS = new Set(["ACC", "KMS", "TML", "NYI", "TKD", "WZA", "HZO"]);

const FLIGHT = /^[A-Z0-9]{2}\s?\d{1,4}[A-Z]?$/;
const AIRPORT = /^[A-Z]{3}$/;
const LOCAL_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** Capitals and single spaces: " kq512 " becomes "KQ 512". */
export function tidyFlight(raw: string): string {
  const s = raw.toUpperCase().replace(/\s+/g, "");
  const m = /^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/.exec(s);
  return m ? `${m[1]} ${m[2]}` : s;
}

// A real local date and time.
function isLocalTime(value: string) {
  if (!LOCAL_TIME.test(value)) return false;
  const d = new Date(`${value}:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 16) === value;
}

/** Problems with the segments, keyed "0.flight", "1.to" and so on, plus "segments" for the whole list. */
export function segmentProblems(segments: Segment[]): Record<string, string> {
  const out: Record<string, string> = {};
  if (!segments.length) out.segments = "Add at least one flight.";
  if (segments.length > MAX_SEGMENTS) out.segments = `A trip can have at most ${MAX_SEGMENTS} flights.`;
  segments.forEach((s, i) => {
    if (!FLIGHT.test(s.flight)) out[`${i}.flight`] = "Enter the flight number, for example KQ 512.";
    if (!AIRPORT.test(s.from)) out[`${i}.from`] = "Enter the 3-letter airport code, for example ACC.";
    if (!AIRPORT.test(s.to)) out[`${i}.to`] = "Enter the 3-letter airport code, for example LHR.";
    if (AIRPORT.test(s.from) && s.from === s.to) out[`${i}.to`] = "Arrival airport must differ from departure.";
    if (!isLocalTime(s.departs)) out[`${i}.departs`] = "Enter the departure date and time.";
    if (!isLocalTime(s.arrives)) out[`${i}.arrives`] = "Enter the arrival date and time.";
    // Local times: allow up to a day "earlier" for time zones, but no more.
    if (isLocalTime(s.departs) && isLocalTime(s.arrives) && Date.parse(`${s.arrives}:00Z`) <= Date.parse(`${s.departs}:00Z`) - 86_400_000) {
      out[`${i}.arrives`] = "Arrival must be after departure.";
    }
    const prev = segments[i - 1];
    if (prev && isLocalTime(prev.departs) && isLocalTime(s.departs) && s.departs < prev.departs) {
      out[`${i}.departs`] = "Each flight must depart after the one before it.";
    }
  });
  return out;
}

/** "ACC → LOS → NBO". A connection in a different airport (ACC → LHR, LGW → JFK) shows both. */
export function routeOf(segments: Segment[]): string {
  const stops: string[] = [];
  for (const s of segments) {
    if (stops.at(-1) !== s.from) stops.push(s.from);
    stops.push(s.to);
  }
  return stops.join(" → ");
}

/** "SA 53" for one flight, "KQ 511, KQ 533" for several. */
export const flightOf = (segments: Segment[]) => segments.map((s) => s.flight).join(", ");

/** True when every airport on the trip is in Ghana. */
export const isDomestic = (segments: Segment[]) => segments.length > 0 && segments.every((s) => GHANA_AIRPORTS.has(s.from) && GHANA_AIRPORTS.has(s.to));

/** A local ticket time stored as-is, with a +00:00 marker (Ghana is on GMT all year). */
export const toStoredTime = (local: string) => `${local}:00+00:00`;

/** Why a trip was cancelled. */
export type CancelReason = "client_cancelled" | "rebooked" | "visa_refused" | "other";
export const CANCEL_REASON_LABEL: Record<CancelReason, string> = {
  client_cancelled: "The client or customer cancelled",
  rebooked: "Rebooked as a new trip",
  visa_refused: "Visa refused",
  other: "Other reason",
};

/**
 * Rebuilds flights for trips saved before flights were stored one by one:
 * a single flight from the first to the last airport of the route.
 */
export function fallbackSegments(trip: { route: string; flight: string; departsAt: string; arrivesAt: string }): Segment[] {
  const airports = trip.route.split("→").map((s) => s.trim());
  const local = (iso: string) => new Date(iso).toISOString().slice(0, 16);
  return [{ flight: FLIGHT.test(trip.flight) ? trip.flight : "", from: airports[0] ?? "", to: airports.at(-1) ?? "", departs: local(trip.departsAt), arrives: local(trip.arrivesAt) }];
}
