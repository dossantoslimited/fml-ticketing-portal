// Shapes for the Activity log screen. Types only, so the browser can import them safely.
import type { ActivityGroup, ActivityRange, Outcome } from "@/domain/activity";

export interface ActivityRow {
  id: number;
  at: string;
  user: string;
  action: string;
  recordType: string;
  record: string;
  note: string;
  outcome: Outcome;
}

export interface ActivityFilters {
  group: ActivityGroup | "all";
  /** A staff member's id, "none" for entries with no signed-in person, or "all". */
  user: string;
  range: ActivityRange;
  page: number;
}

export interface ActivityPage {
  rows: ActivityRow[];
  total: number;
  pages: number;
  users: { id: string; name: string }[];
}

export const ACTIVITY_PAGE_SIZE = 50;
