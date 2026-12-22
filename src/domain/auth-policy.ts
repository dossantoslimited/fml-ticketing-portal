/**
 * Sign-in rules from the design (SignIn screens). Pure functions: no I/O, easy to test.
 */

// ---------- roles ----------

export type StaffRole = "staff_admin" | "staff" | "it";

export const ROLE_LABEL: Record<StaffRole, string> = { staff_admin: "Staff Admin", staff: "Staff", it: "IT" };

/** Screens each role may open. The database enforces the same split with row-level security. */
export type Area = "dashboard" | "trips" | "accounts" | "documents" | "reminders" | "imports" | "retention" | "activity" | "settings" | "staff_accounts" | "agency_settings";

const ACCESS: Record<StaffRole, ReadonlySet<Area>> = {
  // The activity log is for IT only (decided 2026-12-22).
  staff_admin: new Set<Area>(["dashboard", "trips", "accounts", "documents", "reminders", "imports", "retention", "settings", "staff_accounts", "agency_settings"]),
  staff: new Set<Area>(["dashboard", "trips", "accounts", "documents", "reminders", "imports", "settings"]),
  // IT manages staff accounts with the same powers as a Staff Admin (decided 2026-12-22), but sees no travel data.
  it: new Set<Area>(["activity", "settings", "staff_accounts"]),
};

export function canAccess(role: StaffRole, area: Area): boolean {
  return ACCESS[role].has(area);
}

/** Where a role lands after signing in. */
export function homeFor(role: StaffRole): string {
  if (canAccess(role, "dashboard")) return "/";
  return canAccess(role, "staff_accounts") ? "/settings/staff" : "/no-access";
}

// ---------- work email domains ----------

/** Turns "fourche-maline.com, PMDGL.com" into ["fourche-maline.com", "pmdgl.com"]. Blank entries are dropped. */
export function parseEmailDomains(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((d) => d.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
}

/** True only when the part after "@" is exactly one of the allowed domains (no sub-domains, no look-alikes). */
export function isWorkEmail(email: string, allowedDomains: readonly string[]): boolean {
  const at = email.lastIndexOf("@");
  if (at < 1) return false;
  return allowedDomains.includes(email.slice(at + 1).trim().toLowerCase());
}

// ---------- lockout ----------

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 10;

export const INVALID_CREDENTIALS = "Invalid email or password.";

/** Extra line under "Invalid email or password." Only warns on the final attempt, as in the design. */
export function attemptsWarning(attemptsLeft: number, lockMinutes = LOCK_MINUTES): string | undefined {
  if (attemptsLeft === 1) return `Check both and try again. After 1 more incorrect attempt, the account is locked for ${lockMinutes} minutes.`;
  return undefined;
}

/** Warning for wrong authenticator codes. Too many signs the person out for a while. */
export function codesWarning(attemptsLeft: number, lockMinutes = LOCK_MINUTES): string | undefined {
  if (attemptsLeft === 1) return `After 1 more incorrect code, codes are blocked for ${lockMinutes} minutes.`;
  return undefined;
}

// ---------- inactivity ----------

/** Default; Staff Admins change it in Settings → Sign-in security. */
export const INACTIVITY_LIMIT_MS = 30 * 60 * 1000;

/** True when the last activity is older than the limit. A missing or unreadable stamp counts as expired. */
export function isInactive(lastSeen: string | undefined, now: number, limitMs = INACTIVITY_LIMIT_MS): boolean {
  const t = Number(lastSeen);
  if (!lastSeen || !Number.isFinite(t) || t <= 0) return true;
  return now - t > limitMs;
}

// ---------- passwords ----------

export interface PasswordRule {
  id: "length" | "letter" | "number" | "special" | "name";
  label: string;
  met: boolean;
}

/** Name parts of 3 or more letters must not appear in the password, ignoring case. */
function containsName(password: string, fullName: string): boolean {
  const lower = password.toLowerCase();
  return fullName
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((part) => part.length >= 3)
    .some((part) => lower.includes(part));
}

export function passwordRules(password: string, fullName: string): PasswordRule[] {
  return [
    { id: "length", label: "At least 8 characters", met: password.length >= 8 },
    { id: "letter", label: "At least one letter", met: /\p{L}/u.test(password) },
    { id: "number", label: "At least one number", met: /\d/.test(password) },
    { id: "special", label: "At least one special character, such as ! @ # ?", met: /[^\p{L}\d\s]/u.test(password) },
    { id: "name", label: "Does not contain your name", met: password.length > 0 && !containsName(password, fullName) },
  ];
}

export const passwordIsAcceptable = (password: string, fullName: string) =>
  password.length <= 128 && passwordRules(password, fullName).every((r) => r.met);

// ---------- one-time codes ----------

export const isSixDigitCode = (code: string) => /^\d{6}$/.test(code);
