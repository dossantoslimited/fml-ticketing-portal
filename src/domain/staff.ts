/**
 * Staff and access rules (Settings → Staff and access). Pure functions: no I/O, easy to test.
 * Staff Admins and IT manage staff accounts with the same powers.
 */
import { passwordIsAcceptable, type StaffRole } from "./auth-policy";

export const ROLE_DESCRIPTION: Record<StaffRole, string> = {
  staff_admin: "Full access, including agency settings, staff accounts and retention review.",
  staff: "Clients, passengers, documents, trips and reminders.",
  it: "Staff accounts, system health and technical logs. No passenger data.",
};

export const STAFF_ROLES: StaffRole[] = ["staff_admin", "staff", "it"];

/** Something done to a staff account from the Manage window. */
export type StaffChange = "role" | "deactivate" | "reactivate" | "reset_verification" | "reset_password" | "unlock";

export interface ChangeCheck {
  /** Who is making the change. */
  actorId: string;
  /** The account being changed. */
  targetId: string;
  targetRole: StaffRole;
  targetActive: boolean;
  /** For a role change: the new role. */
  newRole?: StaffRole;
  /** Active Staff Admins right now, the target included. */
  activeAdmins: number;
}

/**
 * Why a change is not allowed, or null when it is. Nobody changes their own role, turns off their
 * own account or resets their own verification, and the last active Staff Admin always stays.
 */
export function staffChangeProblem(change: StaffChange, c: ChangeCheck): string | null {
  const self = c.actorId === c.targetId;
  const lastAdmin = c.targetRole === "staff_admin" && c.targetActive && c.activeAdmins <= 1;
  switch (change) {
    case "role":
      if (!c.newRole || c.newRole === c.targetRole) return "Choose a different role.";
      if (self) return "You cannot change your own role. Ask another Staff Admin or IT.";
      if (lastAdmin) return "This is the only Staff Admin. Make someone else Staff Admin first.";
      return null;
    case "deactivate":
      if (!c.targetActive) return "This account is already deactivated.";
      if (self) return "You cannot deactivate your own account.";
      if (lastAdmin) return "This is the only Staff Admin. Make someone else Staff Admin first.";
      return null;
    case "reactivate":
      return c.targetActive ? "This account is already active." : null;
    case "reset_verification":
      if (self) return "You cannot reset your own verification. Ask another Staff Admin or IT.";
      return c.targetActive ? null : "Reactivate the account first.";
    case "reset_password":
    case "unlock":
      return c.targetActive ? null : "Reactivate the account first.";
  }
}

// Letters and digits that are easy to read aloud (no 0/O, 1/I/l), and simple symbols.
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%*?";

/**
 * A temporary password for a new account, shown once to the person who created it. The new staff
 * member must replace it at their first sign-in. `random(n)` returns a whole number from 0 to n-1.
 */
export function temporaryPassword(fullName: string, random: (n: number) => number): string {
  for (;;) {
    const pick = (set: string) => set[random(set.length)];
    const chars = [pick(SYMBOLS), pick(DIGITS), pick(DIGITS), ...Array.from({ length: 11 }, () => pick(LETTERS))];
    // Shuffle so the symbol and digits are not always first.
    for (let i = chars.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    const password = chars.join("");
    if (passwordIsAcceptable(password, fullName)) return password;
  }
}

/** Status shown in the staff list. */
export type StaffStatus = "active" | "locked" | "deactivated" | "invited";

export const STAFF_STATUS_LABEL: Record<StaffStatus, string> = {
  active: "Active",
  locked: "Locked",
  deactivated: "Deactivated",
  invited: "Not signed in yet",
};

export function staffStatus(s: { active: boolean; lockedUntil: string | null; mustChangePassword: boolean }, now: Date): StaffStatus {
  if (!s.active) return "deactivated";
  if (s.lockedUntil && new Date(s.lockedUntil) > now) return "locked";
  if (s.mustChangePassword) return "invited";
  return "active";
}
