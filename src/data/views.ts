import type { Readiness, ReadinessCheck } from "@/domain/readiness";
import type { DocumentStatus } from "@/domain/documents";
import type { PersonnelCategory, Whereabouts } from "@/domain/personnel";
import type { TripStatus } from "@/domain/types";

/** Shapes the screens receive. Safe to pass to client components: no document numbers or birth dates. */

// One row in a trips table.
export interface TripRow {
  id: string;
  passengerId: string;
  passengerName: string;
  account: string;
  isCustomer: boolean;
  route: string;
  domestic: boolean;
  flight: string;
  departsAt: string;
  arrivesAt: string;
  daysToDeparture: number;
  status: TripStatus;
  category?: PersonnelCategory;
  /** Only for booked trips that have not left: readiness matters before departure. */
  readiness?: Readiness & { checks: ReadinessCheck[]; assessedAt?: string };
}

// The filters on the Trips page.
export type TripView = "d3" | "d14" | "upcoming" | "past" | "cancelled";

// All flights, or only international or local (inside Ghana) ones.
export type TripScope = "all" | "international" | "local";
export const TRIP_SCOPES: { id: TripScope; label: string }[] = [
  { id: "all", label: "All" },
  { id: "international", label: "International" },
  { id: "local", label: "Local" },
];

// Filter buttons, in display order.
export const TRIP_VIEWS: { id: TripView; label: string }[] = [
  { id: "d3", label: "Within 3 days" },
  { id: "d14", label: "Within 14 days" },
  { id: "upcoming", label: "Upcoming" },
  { id: "past", label: "Past" },
  { id: "cancelled", label: "Cancelled" },
];

// One row in "Documents requiring attention".
export interface DocumentAlertRow {
  id: string;
  passengerId: string;
  passengerName: string;
  account: string;
  isCustomer: boolean;
  documentType: string;
  expiresOn: string;
  status: DocumentStatus;
}

// One row in "Waiting for verification".
export interface VerificationRow {
  id: string;
  title: string;
  account: string;
  uploadedAt: string;
}

// One person in Personnel status on Home.
export interface PersonnelStatusRow extends Whereabouts {
  id: string;
  name: string;
  company: string;
  category: PersonnelCategory;
}

// Everything the Dashboard shows, worked out on the server in one go.
export interface Dashboard {
  today: string;
  passengersOnFile: { total: number } & Record<PersonnelCategory, number>;
  /** People under a client with no category yet: they are missing from Personnel status. */
  uncategorised: number;
  personnel: PersonnelStatusRow[];
  expired: { total: number; people: number };
  expiringSoon: { total: number; people: number };
  within14: { passengers: number; journeys: number };
  within3: { passengers: number; journeys: number };
  notReadyWithin14: number;
  upcoming: TripRow[];
  documentAlerts: DocumentAlertRow[];
  clientsWithIssues: { client: string; issues: number }[];
  waitingVerification: VerificationRow[];
}
