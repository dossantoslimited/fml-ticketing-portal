import type { Segment } from "@/domain/trips";
import type { TravelDocument } from "@/domain/types";

/** One person a trip can be booked for, with their current documents for the live checks. */
export interface TripPerson {
  id: string;
  name: string;
  documents: TravelDocument[];
}

/** Everything the New trip form needs to choose who travels. */
export interface TripChoices {
  clients: { id: string; name: string; passengers: TripPerson[] }[];
  customers: TripPerson[];
  /** Months a passport must be valid at departure (Settings → Document rules). */
  passportMinMonths: number;
}

/** A trip on the Change trip page. */
export interface TripDetail {
  id: string;
  status: "booked" | "completed" | "cancelled";
  route: string;
  departsAt: string;
  cancelReason?: string;
  ticketName: string;
  segments: Segment[];
  person: TripPerson & { isCustomer: boolean; clientName?: string };
}
