import { describe, expect, it } from "vitest";
import { LOCK_MINUTES, MAX_FAILED_ATTEMPTS } from "@/domain/auth-policy";
import { attemptSecondStep, attemptSignIn, lockKey, type LockStore, type PasswordCheck } from "./lockout";

// In-memory copy of the sign_in_attempts table and its database functions, following the same rules.
function fakeStore(clock = { now: Date.UTC(2026, 11, 17, 9, 0) }) {
  const rows = new Map<string, { count: number; lockedUntil: number | null }>();

  const store: LockStore = {
    async lockedUntil(key) {
      const row = rows.get(key);
      return row?.lockedUntil && row.lockedUntil > clock.now ? new Date(row.lockedUntil) : null;
    },
    async recordFailure(key) {
      const row = rows.get(key) ?? { count: 0, lockedUntil: null };
      // An expired lock starts a fresh count.
      if (row.lockedUntil && row.lockedUntil <= clock.now) Object.assign(row, { count: 0, lockedUntil: null });
      row.count++;
      rows.set(key, row);
      if (row.count >= MAX_FAILED_ATTEMPTS) {
        row.count = 0;
        row.lockedUntil = clock.now + LOCK_MINUTES * 60_000;
        return { attemptsLeft: 0, lockedUntil: new Date(row.lockedUntil) };
      }
      return { attemptsLeft: MAX_FAILED_ATTEMPTS - row.count, lockedUntil: null };
    },
    async clear(key) {
      rows.delete(key);
    },
  };
  return { store, rows, clock };
}

// Password checker that knows one account, and counts how often it was asked.
function fakePasswords(accounts: Record<string, string>) {
  let calls = 0;
  const check = async (email: string, password: string): Promise<PasswordCheck> => {
    calls++;
    return accounts[email.toLowerCase()] === password ? "ok" : "invalid";
  };
  return { check, calls: () => calls };
}

// Activity log stand-in that keeps entries in a list.
function fakeLog() {
  const entries: string[] = [];
  const log = async (action: string, detail: Record<string, string | number>) => {
    entries.push(`${action} ${JSON.stringify(detail)}`);
  };
  return { log, entries };
}

const EMAIL = "ama.ofori@fourchemaline.example";
const PASSWORD = "Right#2027";

describe("password step with lockout", () => {
  it("signs in with the right password and clears earlier failures", async () => {
    const { store, rows } = fakeStore();
    const pw = fakePasswords({ [EMAIL]: PASSWORD });
    const { log } = fakeLog();
    await attemptSignIn(store, pw.check, log, EMAIL, "wrong");
    expect(await attemptSignIn(store, pw.check, log, EMAIL, PASSWORD)).toEqual({ kind: "ok" });
    expect(rows.size).toBe(0);
  });

  it("gives the same message for a wrong password and an unknown email", async () => {
    const { store } = fakeStore();
    const pw = fakePasswords({ [EMAIL]: PASSWORD });
    const { log } = fakeLog();
    const wrongPassword = await attemptSignIn(store, pw.check, log, EMAIL, "nope");
    const unknownEmail = await attemptSignIn(store, pw.check, log, "nobody@fourchemaline.example", "nope");
    expect(wrongPassword).toEqual(unknownEmail);
    expect(wrongPassword).toMatchObject({ kind: "invalid", message: "Invalid email or password." });
  });

  it("warns before the last attempt, then locks for 10 minutes on the fifth", async () => {
    const { store, clock } = fakeStore();
    const pw = fakePasswords({ [EMAIL]: PASSWORD });
    const { log } = fakeLog();
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await attemptSignIn(store, pw.check, log, EMAIL, "nope"));
    expect(results.slice(0, 3).every((r) => r.kind === "invalid" && !r.warning)).toBe(true);
    expect(results[3]).toMatchObject({ kind: "invalid", warning: expect.stringContaining("After 1 more incorrect attempt") });
    expect(results[4]).toEqual({ kind: "locked", until: new Date(clock.now + 10 * 60_000).toISOString() });
  });

  it("does not check the password while locked, so a lock cannot confirm a correct guess", async () => {
    const { store } = fakeStore();
    const pw = fakePasswords({ [EMAIL]: PASSWORD });
    const { log } = fakeLog();
    for (let i = 0; i < 5; i++) await attemptSignIn(store, pw.check, log, EMAIL, "nope");
    const callsBefore = pw.calls();
    expect((await attemptSignIn(store, pw.check, log, EMAIL, PASSWORD)).kind).toBe("locked");
    expect(pw.calls()).toBe(callsBefore);
  });

  it("unlocks by itself after 10 minutes with a fresh count", async () => {
    const { store, clock } = fakeStore();
    const pw = fakePasswords({ [EMAIL]: PASSWORD });
    const { log } = fakeLog();
    for (let i = 0; i < 5; i++) await attemptSignIn(store, pw.check, log, EMAIL, "nope");
    clock.now += 10 * 60_000 + 1;
    expect((await attemptSignIn(store, pw.check, log, EMAIL, "nope")).kind).toBe("invalid");
    expect(await attemptSignIn(store, pw.check, log, EMAIL, PASSWORD)).toEqual({ kind: "ok" });
  });

  it("counts per account, whatever the letter case or spaces in the email", async () => {
    const { store } = fakeStore();
    const pw = fakePasswords({ [EMAIL]: PASSWORD });
    const { log } = fakeLog();
    for (let i = 0; i < 5; i++) await attemptSignIn(store, pw.check, log, i % 2 ? EMAIL.toUpperCase() : EMAIL, "nope");
    expect((await attemptSignIn(store, pw.check, log, EMAIL, PASSWORD)).kind).toBe("locked");
    expect(lockKey("email", " Ama.Ofori@FourcheMaline.example ")).toBe(lockKey("email", EMAIL));
  });

  it("keeps email addresses out of the log", async () => {
    const { store } = fakeStore();
    const pw = fakePasswords({ [EMAIL]: PASSWORD });
    const { log, entries } = fakeLog();
    await attemptSignIn(store, pw.check, log, EMAIL, "nope");
    await attemptSignIn(store, pw.check, log, EMAIL, PASSWORD);
    expect(entries.join("\n")).not.toMatch(/@|ofori/i);
  });

  it("reports a Supabase problem without counting it as a failed attempt", async () => {
    const { store, rows } = fakeStore();
    const { log } = fakeLog();
    expect((await attemptSignIn(store, async () => "error", log, EMAIL, "x")).kind).toBe("error");
    expect(rows.size).toBe(0);
  });

  it("refuses entry if the lock check itself fails, instead of skipping it", async () => {
    const { store } = fakeStore();
    const pw = fakePasswords({ [EMAIL]: PASSWORD });
    const { log } = fakeLog();
    store.lockedUntil = async () => {
      throw new Error("database down");
    };
    expect((await attemptSignIn(store, pw.check, log, EMAIL, PASSWORD)).kind).toBe("error");
    expect(pw.calls()).toBe(0);
  });
});

describe("code step with lockout", () => {
  const USER = "11111111-1111-4111-8111-111111111111";

  it("accepts a right code and clears earlier failures", async () => {
    const { store, rows } = fakeStore();
    const { log } = fakeLog();
    await attemptSecondStep(store, log, USER, async () => false);
    expect(await attemptSecondStep(store, log, USER, async () => true)).toEqual({ kind: "ok" });
    expect(rows.size).toBe(0);
  });

  it("locks after 5 wrong codes and then stops checking codes", async () => {
    const { store } = fakeStore();
    const { log } = fakeLog();
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await attemptSecondStep(store, log, USER, async () => false));
    expect(results[3]).toEqual({ kind: "wrong", attemptsLeft: 1 });
    expect(results[4].kind).toBe("locked");

    let checked = false;
    const after = await attemptSecondStep(store, log, USER, async () => (checked = true));
    expect(after.kind).toBe("locked");
    expect(checked).toBe(false);
  });

  it("keeps code failures separate from password failures for the same person", () => {
    expect(lockKey("second-step", USER)).not.toBe(lockKey("email", USER));
  });

  it("fails closed if the counter cannot be read", async () => {
    const { store } = fakeStore();
    const { log } = fakeLog();
    store.lockedUntil = async () => {
      throw new Error("database down");
    };
    expect((await attemptSecondStep(store, log, USER, async () => true)).kind).toBe("error");
  });
});
