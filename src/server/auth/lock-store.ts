import "server-only";
import { getRulesWithSecretKey } from "@/data/rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { logActivity } from "@/server/activity-log";
import type { LockStore, LogFn } from "./lockout";

// The real failed-attempt counter, kept in the sign_in_attempts table.
// The database functions are only callable with the secret key, never from the browser.
export function supabaseLockStore(): LockStore {
  const admin = createAdminClient();

  return {
    // Ask the database whether this key is locked right now.
    async lockedUntil(key) {
      const { data, error } = await admin.rpc("sign_in_lock", { p_email_hash: key });
      if (error) throw new Error(`sign_in_lock failed: ${error.code}`);
      return data ? new Date(data as string) : null;
    },

    // Count one failure in a single database statement, so two quick attempts cannot both slip through.
    // The limit and lock length come from Settings → Sign-in security.
    async recordFailure(key) {
      const { maxAttempts, lockMinutes } = await getRulesWithSecretKey();
      const { data, error } = await admin
        .rpc("record_failed_sign_in", { p_email_hash: key, p_max: maxAttempts, p_lock: `${lockMinutes} minutes` })
        .single<{ attempts_left: number; locked_until: string | null }>();
      if (error || !data) throw new Error(`record_failed_sign_in failed: ${error?.code}`);
      return { attemptsLeft: data.attempts_left, lockedUntil: data.locked_until ? new Date(data.locked_until) : null, lockMinutes };
    },

    // Remove the counter after a success.
    async clear(key) {
      const { error } = await admin.rpc("clear_sign_in_attempts", { p_email_hash: key });
      if (error) throw new Error(`clear_sign_in_attempts failed: ${error.code}`);
    },
  };
}

// Writes lockout events to the activity log for a given person (or nobody, before sign-in).
export function lockoutLogger(actor?: string): LogFn {
  return (action, detail) => logActivity({ action, actor, detail });
}
