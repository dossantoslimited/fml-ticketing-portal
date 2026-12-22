import { createHash } from "node:crypto";
import { INVALID_CREDENTIALS, attemptsWarning } from "@/domain/auth-policy";

// Lockout rules for both sign-in steps: the password, and the authenticator code.
// Storage and Supabase are passed in, so these rules can be tested without a database.

// Where failed attempts are counted. The real one is in lock-store.ts.
export interface LockStore {
  // End of the current lock, or null if not locked.
  lockedUntil(key: string): Promise<Date | null>;
  // Adds one failure; locks after the limit. Returns attempts left and the lock end, if any.
  // lockMinutes: how long a lock lasts, for the warning message (Settings → Sign-in security).
  recordFailure(key: string): Promise<{ attemptsLeft: number; lockedUntil: Date | null; lockMinutes?: number }>;
  // Forgets earlier failures after a success.
  clear(key: string): Promise<void>;
}

// Actions written to the activity log by these rules.
export type LockoutLogAction =
  | "auth.sign_in_failed"
  | "auth.account_locked"
  | "auth.password_accepted"
  | "auth.code_rejected"
  | "auth.codes_locked";

export type LogFn = (action: LockoutLogAction, detail: Record<string, string | number>) => Promise<void>;

// Turns an email or user id into a fixed-length fingerprint, so the counters never store the value itself.
export function lockKey(kind: "email" | "second-step", value: string): string {
  const normalised = kind === "email" ? value.trim().toLowerCase() : value;
  return createHash("sha256").update(`${kind}:${normalised}`).digest("hex");
}

// ---------- step 1: email and password ----------

export type PasswordCheck = "ok" | "invalid" | "error";

export type SignInResult =
  | { kind: "ok" }
  | { kind: "invalid"; message: string; warning?: string }
  | { kind: "locked"; until: string }
  | { kind: "error"; message: string };

const UNAVAILABLE = "Sign-in is unavailable right now. Try again in a few minutes.";

export async function attemptSignIn(
  store: LockStore,
  checkPassword: (email: string, password: string) => Promise<PasswordCheck>,
  log: LogFn,
  email: string,
  password: string,
): Promise<SignInResult> {
  const key = lockKey("email", email);
  // Short, non-reversible reference so log entries for the same account can be grouped.
  const ref = key.slice(0, 12);

  try {
    // A locked account is not even tried, so a correct guess cannot be confirmed during the lock.
    const lock = await store.lockedUntil(key);
    if (lock) return { kind: "locked", until: lock.toISOString() };

    // Ask Supabase whether the password is right.
    const outcome = await checkPassword(email, password);

    // Right password: forget earlier failures.
    if (outcome === "ok") {
      await store.clear(key);
      await log("auth.password_accepted", { ref });
      return { kind: "ok" };
    }

    // Supabase itself had a problem: do not count it against the person.
    if (outcome === "error") return { kind: "error", message: UNAVAILABLE };

    // Wrong email or password: count it, and lock on the last allowed attempt.
    const { attemptsLeft, lockedUntil, lockMinutes } = await store.recordFailure(key);
    if (lockedUntil) {
      await log("auth.account_locked", { ref });
      return { kind: "locked", until: lockedUntil.toISOString() };
    }
    await log("auth.sign_in_failed", { ref, attemptsLeft });
    return { kind: "invalid", message: INVALID_CREDENTIALS, warning: attemptsWarning(attemptsLeft, lockMinutes) };
  } catch {
    // If the lock check itself fails, refuse entry rather than skipping the protection.
    return { kind: "error", message: UNAVAILABLE };
  }
}

// ---------- step 2: authenticator code ----------

export type CodeResult = { kind: "ok" } | { kind: "wrong"; attemptsLeft: number; lockMinutes?: number } | { kind: "locked"; until: string } | { kind: "error" };

export async function attemptSecondStep(store: LockStore, log: LogFn, userId: string, verify: () => Promise<boolean>): Promise<CodeResult> {
  const key = lockKey("second-step", userId);

  try {
    // Too many wrong codes recently: stop here.
    const lock = await store.lockedUntil(key);
    if (lock) return { kind: "locked", until: lock.toISOString() };

    // Right code: forget earlier failures.
    if (await verify()) {
      await store.clear(key);
      return { kind: "ok" };
    }

    // Wrong code: count it, and lock on the last allowed attempt.
    const { attemptsLeft, lockedUntil, lockMinutes } = await store.recordFailure(key);
    if (lockedUntil) {
      await log("auth.codes_locked", {});
      return { kind: "locked", until: lockedUntil.toISOString() };
    }
    await log("auth.code_rejected", { attemptsLeft });
    return { kind: "wrong", attemptsLeft, lockMinutes };
  } catch {
    // Fail closed, as above.
    return { kind: "error" };
  }
}
