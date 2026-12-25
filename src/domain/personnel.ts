import { GHANA_AIRPORTS } from "./trips";
import type { TripStatus } from "./types";

/**
 * Personnel categories, and where each person is, worked out from their flights.
 * Pure functions: no I/O, easy to test.
 */

// ---------- categories ----------

/** What a client's person is. Stored in the database. */
export type ClientCategory = "expatriate" | "local";
/** The three groups staff work with. A private customer is a Walk-in. */
export type PersonnelCategory = ClientCategory | "walk_in";

export const CATEGORY_LABEL: Record<PersonnelCategory, string> = { expatriate: "Expatriate", local: "Local", walk_in: "Walk-in" };
/** The group names on tabs. */
export const CATEGORY_GROUP: Record<PersonnelCategory, string> = { expatriate: "Expatriates", local: "Local", walk_in: "Walk-ins" };
export const CATEGORIES = Object.keys(CATEGORY_GROUP) as PersonnelCategory[];

export const isClientCategory = (value: unknown): value is ClientCategory => value === "expatriate" || value === "local";

/** The group a person belongs to, or undefined when a client's person has no category yet. */
export const categoryOf = (p: { accountType: "client" | "customer"; category?: ClientCategory }): PersonnelCategory | undefined =>
  p.accountType === "customer" ? "walk_in" : p.category;

// ---------- Personnel status ----------

export type PersonnelStatus = "in_transit" | "on_site" | "in_country" | "off_site" | "home_country" | "outside_country" | "unknown";

export const STATUS_LABEL: Record<PersonnelStatus, string> = {
  in_transit: "In-transit",
  on_site: "On-site",
  in_country: "In-country",
  off_site: "Off-site",
  home_country: "Home country",
  outside_country: "Outside country",
  unknown: "Not known",
};

/** The statuses that apply to each group, in display order. */
export const STATUSES_FOR: Record<PersonnelCategory, PersonnelStatus[]> = {
  expatriate: ["in_country", "in_transit", "home_country", "unknown"],
  local: ["on_site", "off_site", "in_transit", "outside_country", "unknown"],
  walk_in: ["in_country", "in_transit", "outside_country", "unknown"],
};

/** Statuses that mean the person is on the ground in Ghana. */
export const IN_GHANA: ReadonlySet<PersonnelStatus> = new Set<PersonnelStatus>(["in_country", "on_site", "off_site"]);

/** Airports that serve the offshore work site: Takoradi. */
const WORK_SITE = new Set(["TKD"]);

export interface FlightFact {
  route: string;
  departsAt: string;
  arrivesAt: string;
  status: TripStatus;
}

export interface Whereabouts {
  status: PersonnelStatus;
  /** The trip the status comes from, if any. */
  basis?: { kind: "last" | "current" | "next"; route: string; on: string };
}

const airports = (route: string) => route.split("→").map((s) => s.trim());
const dayOf = (iso: string) => iso.slice(0, 10);

/**
 * Where a person is, from their trips:
 *   - travelling today, or between departure and arrival: In-transit;
 *   - otherwise, where their last trip ended;
 *   - with no past trip, where their next trip starts (they must be there to board);
 *   - with no trips at all: Not known. The system never guesses that someone is in Ghana.
 */
export function whereabouts(category: PersonnelCategory, trips: readonly FlightFact[], today: Date): Whereabouts {
  const now = today.toISOString().slice(0, 10);
  // Stored times are UTC; compare whole days, as the rest of the system does.
  const flown = trips
    .filter((t) => t.status !== "cancelled")
    .map((t) => ({ ...t, from: dayOf(new Date(t.departsAt).toISOString()), to: dayOf(new Date(t.arrivesAt).toISOString()) }))
    .sort((a, b) => a.departsAt.localeCompare(b.departsAt));

  const current = flown.find((t) => t.from <= now && t.to >= now);
  if (current) return { status: "in_transit", basis: { kind: "current", route: current.route, on: current.departsAt } };

  const last = flown.filter((t) => t.to < now).at(-1);
  if (last) return { status: placeStatus(category, airports(last.route).at(-1) ?? ""), basis: { kind: "last", route: last.route, on: last.arrivesAt } };

  const next = flown.find((t) => t.from > now);
  if (next) return { status: placeStatus(category, airports(next.route)[0] ?? ""), basis: { kind: "next", route: next.route, on: next.departsAt } };

  return { status: "unknown" };
}

// What being at an airport's city means for each group.
function placeStatus(category: PersonnelCategory, airport: string): PersonnelStatus {
  if (!airport) return "unknown";
  const inGhana = GHANA_AIRPORTS.has(airport);
  if (category === "local") return WORK_SITE.has(airport) ? "on_site" : inGhana ? "off_site" : "outside_country";
  if (inGhana) return "in_country";
  return category === "expatriate" ? "home_country" : "outside_country";
}
