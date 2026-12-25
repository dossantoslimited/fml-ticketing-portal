// Core records of the travel system. These mirror the tables planned for Supabase in slice 2.

import type { ClientCategory } from "./personnel";

// A passenger belongs to a corporate client, or is a private customer.
export type AccountType = "client" | "customer";

// A person who travels.
export interface Passenger {
  id: string;
  fullName: string;
  accountType: AccountType;
  /** Set when accountType is "client". */
  clientName?: string;
  /** Expatriate or Local, for a client's person. A customer is a Walk-in and has none. */
  category?: ClientCategory;
}

// The two document types the agency checks.
export type DocumentType = "passport" | "ghana_card";

/** Upload alone is never proof: only "verified" counts as a usable document. */
export type VerificationStatus = "unverified" | "verified" | "rejected";

// One uploaded passport or Ghana Card. The document number is deliberately not part of this shape.
export interface TravelDocument {
  id: string;
  passengerId: string;
  type: DocumentType;
  /** ISO date (yyyy-mm-dd). Known only after extraction. */
  expiresOn?: string;
  verification: VerificationStatus;
  uploadedAt: string;
  verifiedAt?: string;
}

// Where a booking stands.
export type TripStatus = "booked" | "completed" | "cancelled";

/** Result of comparing the ticket name with the verified document. */
export type NameMatch = "match" | "mismatch" | "not_checked";

// One booked journey for one passenger.
export interface Trip {
  id: string;
  passengerId: string;
  route: string;
  flight: string;
  /** ISO date-time with offset. */
  departsAt: string;
  arrivesAt: string;
  domestic: boolean;
  status: TripStatus;
  nameMatch: NameMatch;
  /** Name on the ticket, shown only when it does not match. */
  ticketName?: string;
  assessedAt?: string;
}
