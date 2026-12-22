// Shapes for the Staff and access screen. Types only, so the browser can import them safely.
import type { StaffRole } from "@/domain/auth-policy";
import type { StaffStatus } from "@/domain/staff";

export interface StaffRow {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
  status: StaffStatus;
  /** When a lock ends (ISO time), if locked now. */
  lockedUntil: string | null;
  /** Last sign-in (ISO time), or null if never. */
  lastSignIn: string | null;
  /** True for the signed-in person's own account. */
  isMe: boolean;
}

export interface StaffList {
  rows: StaffRow[];
  /** Active Staff Admins: the screen warns when there is only one. */
  activeAdmins: number;
}
