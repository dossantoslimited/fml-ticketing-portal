import "server-only";
import { LOCK_MINUTES, MAX_FAILED_ATTEMPTS } from "@/domain/auth-policy";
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
    async recordFailure(key) {
      const { data, error } = await admin
        .rpc("record_failed_sign_in", { p_email_hash: key, p_max: MAX_FAILED_ATTEMPTS, p_lock: `${LOCK_MINUTES} minutes` })
        .single<{ attempts_left: number; locked_until: string | null }>();
      if (error || !data) throw new Error(`record_failed_sign_in failed: ${error?.code}`);
      return { attemptsLeft: data.attempts_left, lockedUntil: data.locked_until ? new Date(data.locked_until) : null };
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
