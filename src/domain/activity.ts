/**
 * How activity log entries are shown (Activity log screen, IT only). Pure functions: no I/O.
 * The screen shows record references, never passenger names or document details.
 */
import { ROLE_LABEL, type StaffRole } from "./auth-policy";

export type ActivityGroup = "sign_in" | "staff" | "accounts" | "documents" | "trips";

export const ACTIVITY_GROUPS: { id: ActivityGroup; label: string; prefixes: string[] }[] = [
  { id: "sign_in", label: "Sign-in and security", prefixes: ["auth."] },
  { id: "staff", label: "Staff accounts, roles and settings", prefixes: ["staff.", "settings."] },
  { id: "accounts", label: "Clients and personnel", prefixes: ["client.", "passenger.", "customer."] },
  { id: "documents", label: "Documents", prefixes: ["document."] },
  { id: "trips", label: "Trips", prefixes: ["trip."] },
];

const ACTION_LABEL: Record<string, string> = {
  "auth.signed_in": "Signed in",
  "auth.signed_out": "Signed out",
  "auth.sign_in_failed": "Sign-in failed: wrong email or password",
  "auth.account_locked": "Account locked after wrong passwords",
  "auth.password_accepted": "Password accepted",
  "auth.code_rejected": "Wrong authenticator code",
  "auth.codes_locked": "Locked after wrong authenticator codes",
  "auth.authenticator_set_up": "Microsoft Authenticator set up",
  "auth.first_password_set": "First password chosen",
  "auth.password_reset": "Password reset",
  "staff.added": "Staff account added",
  "staff.role_changed": "Role changed",
  "staff.unlocked": "Account unlocked",
  "staff.password_reset_sent": "Password reset link sent",
  "staff.verification_reset": "Verification reset",
  "staff.deactivated": "Account deactivated",
  "staff.reactivated": "Account reactivated",
  "client.registered": "Client registered",
  "client.coordinator_updated": "Client coordinator updated",
  "passenger.added": "Personnel added",
  "customer.added": "Walk-in added",
  "passenger.contact_updated": "Personal details updated",
  "passenger.closed": "Profile closed",
  "passenger.reopened": "Profile reopened",
  "trip.imported": "Trip imported from an itinerary",
  "passenger.deleted": "Personnel deleted",
  "document.deleted": "Document deleted",
  "document.visa_added": "Visa added",
  "document.permit_added": "Permit added",
  "document.visa_permit_deleted": "Visa or permit deleted",
  "document.verified": "Document verified and saved",
  "trip.added": "Trip added",
  "trip.changed": "Trip changed",
  "trip.cancelled": "Trip cancelled",
  "settings.profile_updated": "Own profile updated",
  "settings.rules_updated": "Agency settings changed",
  "settings.password_link_sent": "Password change link sent",
  "auth.authenticator_removed": "Authenticator removed to move to a new phone",
};

export const actionLabel = (action: string) => ACTION_LABEL[action] ?? action.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const FAILED = new Set(["auth.sign_in_failed", "auth.account_locked", "auth.code_rejected", "auth.codes_locked"]);
export type Outcome = "success" | "failed";
export const outcomeOf = (action: string): Outcome => (FAILED.has(action) ? "failed" : "success");

const RECORD_TYPE: Record<string, { label: string; prefix: string }> = {
  passenger: { label: "Personnel", prefix: "PAX" },
  trip: { label: "Trip", prefix: "TRP" },
  client: { label: "Client", prefix: "CLI" },
  staff: { label: "Staff account", prefix: "USR" },
};

/** "Trip" and "TRP-1A2B3C4D": the type and a short reference, so IT can trace an entry without seeing names. */
export function recordOf(subjectType: string | null, subjectId: string | null): { type: string; ref: string } {
  if (!subjectType) return { type: "—", ref: "—" };
  const t = RECORD_TYPE[subjectType] ?? { label: subjectType, prefix: subjectType.slice(0, 3).toUpperCase() };
  const short = (subjectId ?? "").replace(/-/g, "").slice(0, 8).toUpperCase();
  return { type: t.label, ref: short ? `${t.prefix}-${short}` : "—" };
}

const REASON: Record<string, string> = {
  client_cancelled: "client cancelled",
  rebooked: "rebooked",
  visa_refused: "visa refused",
  changed_employer: "changed employer",
  left_company: "left the company",
  requested_by_client: "requested by client",
  other: "other",
};

const isRole = (v: unknown): v is StaffRole => v === "staff_admin" || v === "staff" || v === "it";

/** A short, safe note from the entry's detail: roles, reasons, counts. Never personal data. */
export function detailNote(action: string, detail: Record<string, unknown>): string {
  const parts: string[] = [];
  if (isRole(detail.from) && isRole(detail.to)) parts.push(`${ROLE_LABEL[detail.from]} → ${ROLE_LABEL[detail.to]}`);
  else if (isRole(detail.role)) parts.push(`Role: ${ROLE_LABEL[detail.role]}`);
  if (typeof detail.reason === "string") parts.push(`Reason: ${REASON[detail.reason] ?? detail.reason}`);
  if (typeof detail.type === "string") parts.push(detail.type === "ghana_card" ? "Ghana Card" : detail.type === "passport" ? "Passport" : detail.type);
  if (typeof detail.capture === "string") parts.push(detail.capture === "read" ? "read automatically" : detail.capture === "partial" ? "partly read" : "typed by hand");
  if (typeof detail.segments === "number") parts.push(`${detail.segments} flight${detail.segments === 1 ? "" : "s"}`);
  if (detail.domestic === true) parts.push("domestic");
  if (typeof detail.attemptsLeft === "number" && action === "auth.sign_in_failed") parts.push(`${detail.attemptsLeft} attempts left`);
  if (detail.from === "document") parts.push("from a document upload");
  return parts.join(" · ");
}

export type ActivityRange = "today" | "7d" | "30d" | "all";
export const ACTIVITY_RANGES: { id: ActivityRange; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "all", label: "All time" },
];

/** Start of a date range (Ghana time is GMT), or null for all time. */
export function rangeStart(range: ActivityRange, now: Date): Date | null {
  if (range === "all") return null;
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (range === "7d") start.setUTCDate(start.getUTCDate() - 6);
  if (range === "30d") start.setUTCDate(start.getUTCDate() - 29);
  return start;
}
