/**
 * Reads an itinerary PDF from the agency's booking system. The PDF's text arrives as a list of
 * pieces in reading order (one per label or value). Each flight is a block that starts with
 * "DEPARTURE:". One PDF holds one passenger. Times are local, as printed, like trips typed by hand.
 */
import { tidyFlight, type Segment } from "./trips";

export interface Itinerary {
  /** As printed: "SURNAME/FIRST NAMES". */
  bookingName: string;
  /** "FIRST NAMES SURNAME", for the ticket-name check and matching. */
  name: string;
  reservationCode?: string;
  segments: Segment[];
  /** Flights found but not fully read, by number (1 = first flight). */
  unread: number[];
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const FLIGHT = /^[A-Z0-9]{2} \d{1,4}[A-Z]?$/;
const AIRPORT = /^[A-Z]{3}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
// "WEDNESDAY 09 SEP"
const DAY = /^(?:[A-Z]+DAY )?(\d{1,2}) ([A-Z]{3})$/;

const pad = (n: number) => String(n).padStart(2, "0");

// The value right after a label, if there is one.
function after(items: string[], label: string, from = 0, to = items.length) {
  const i = items.indexOf(label, from);
  return i >= 0 && i + 1 < to ? items[i + 1] : undefined;
}

// "SURNAME/FIRST NAMES" → "FIRST NAMES SURNAME".
export function nameFromBooking(raw: string): string {
  const [surname, first = ""] = raw.replace(/^»\s*/, "").split("/");
  // Booking systems add the title after the first names: "AMA MRS".
  const firstNames = first.trim().replace(/\s+(MR|MRS|MS|MISS|DR|MSTR)$/, "");
  return [firstNames, surname].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

/** Reads the booking. Returns null when the file does not look like one of the booking system's itineraries. */
export function readItinerary(raw: string[]): Itinerary | null {
  const items = raw.map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
  const starts = items.flatMap((s, i) => (s === "DEPARTURE:" ? [i] : []));
  if (!starts.length) return null;

  // The year: the first "09 SEP 2026" near the top of the file.
  const head = items.slice(0, starts[0]).join(" ");
  const yearMatch = /\b\d{1,2} ([A-Z]{3}) (\d{4})\b/.exec(head);
  if (!yearMatch) return null;
  let year = Number(yearMatch[2]);
  let lastMonth = MONTHS.indexOf(yearMatch[1]);

  const passenger = items.find((s) => s.startsWith("»")) ?? after(items, "PREPARED FOR", 0, starts[0]);
  if (!passenger || !passenger.includes("/")) return null;
  const bookingName = passenger.replace(/^»\s*/, "").trim();

  const segments: Segment[] = [];
  const unread: number[] = [];
  starts.forEach((start, n) => {
    const end = starts[n + 1] ?? items.length;
    const block = items.slice(start, end);
    const day = (text?: string) => {
      const m = text ? DAY.exec(text) : null;
      if (!m || !MONTHS.includes(m[2])) return null;
      const month = MONTHS.indexOf(m[2]);
      // Into the next year (a December trip returning in January).
      if (month < lastMonth - 6) year += 1;
      lastMonth = month;
      return `${year}-${pad(month + 1)}-${pad(Number(m[1]))}`;
    };
    const departDay = day(after(block, "DEPARTURE:"));
    const arriveDay = block.includes("ARRIVAL:") ? day(after(block, "ARRIVAL:")) : departDay;
    const flight = block.find((s) => FLIGHT.test(s));
    // An airport code is followed by its city ("ACC", "ACCRA, GHANA").
    const airports = block.filter((s, i) => AIRPORT.test(s) && (block[i + 1] ?? "").includes(","));
    const departs = after(block, "Departing At:");
    const arrives = after(block, "Arriving At:");

    if (!departDay || !arriveDay || !flight || airports.length < 2 || !departs || !arrives || !TIME.test(departs) || !TIME.test(arrives)) {
      unread.push(n + 1);
      return;
    }
    let arriveOn = arriveDay;
    // Same printed day but an earlier time: the flight lands the next day.
    if (arriveDay === departDay && arrives < departs) arriveOn = new Date(Date.parse(`${departDay}T00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    segments.push({
      flight: tidyFlight(flight).replace(/ 0+(\d)/, " $1"),
      from: airports[0],
      to: airports[1],
      departs: `${departDay}T${departs}`,
      arrives: `${arriveOn}T${arrives}`,
    });
  });

  if (!segments.length) return null;
  return { bookingName, name: nameFromBooking(bookingName), reservationCode: after(items, "RESERVATION CODE", 0, starts[0]), segments, unread };
}

/** More than this between landing and the next flight starts a new trip (the return). */
const NEW_TRIP_GAP_MS = 24 * 3_600_000;

/** Splits the flights into trips, one per direction: a stay of over 24 hours starts the next trip. */
export function splitIntoTrips(segments: Segment[]): Segment[][] {
  const trips: Segment[][] = [];
  segments.forEach((s, i) => {
    const prev = segments[i - 1];
    const gap = prev ? Date.parse(`${s.departs}:00Z`) - Date.parse(`${prev.arrives}:00Z`) : Infinity;
    if (!prev || gap > NEW_TRIP_GAP_MS) trips.push([s]);
    else trips[trips.length - 1].push(s);
  });
  return trips;
}

/** Same words in any order, ignoring case and punctuation: "LACEY/KANE" matches "Kane Lacey". */
export const nameKey = (name: string) =>
  name
    .toUpperCase()
    .replace(/[^A-Z]+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .sort()
    .join(" ");

/**
 * True when two names are probably the same person but not written the same: one holds every word of
 * the other, with at least two in common ("AMA MENSAH" and "Ama Serwaa Mensah"). Only ever a suggestion.
 */
export function isSimilarName(a: string, b: string): boolean {
  const [x, y] = [nameKey(a).split(" "), nameKey(b).split(" ")];
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 2 && nameKey(a) !== nameKey(b) && short.every((w) => long.includes(w));
}

/** At most this many files in one batch. */
export const MAX_BATCH = 20;
