// Server only: this client holds the secret key, which skips the database's access rules.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env/public";
import { supabaseSecretKey } from "@/lib/env/server";

// Use only for the few jobs the browser must never do itself:
// lockout counters, backup codes, password changes and the activity log.
export function createAdminClient() {
  return createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, supabaseSecretKey(), {
    // No stored session: every call is a fresh, server-side request.
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
