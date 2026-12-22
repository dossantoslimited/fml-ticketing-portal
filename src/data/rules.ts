import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { z } from "zod";
import { DEFAULT_RULES, type AgencyRules } from "@/domain/rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient } from "@/lib/supabase/server";

export const RULE_COLUMNS = "passport_min_months, passport_bands, ghana_bands, max_attempts, lock_minutes, idle_minutes, updated_at, updated_by";

const rulesRow = z.object({
  passport_min_months: z.number().int(),
  passport_bands: z.array(z.number().int()),
  ghana_bands: z.array(z.number().int()),
  max_attempts: z.number().int(),
  lock_minutes: z.number().int(),
  idle_minutes: z.number().int(),
  updated_at: z.string().optional(),
  updated_by: z.string().nullable().optional(),
});

export interface SavedRules {
  rules: AgencyRules;
  updatedAt?: string;
  updatedBy?: string;
}

/**
 * Reads the agency rules. Until the settings migration has run, or if the read fails, the
 * built-in defaults apply, so the app keeps working with the same rules as before.
 */
async function readRules(client: SupabaseClient): Promise<SavedRules> {
  const { data, error } = await client.from("agency_settings").select(RULE_COLUMNS).eq("id", 1).maybeSingle();
  const row = rulesRow.safeParse(data);
  if (error || !row.success) {
    if (error && error.code !== "42P01") console.error("agency_settings read failed", { code: error.code });
    return { rules: DEFAULT_RULES };
  }
  const r = row.data;
  const sorted = (xs: number[]) => [...xs].sort((a, b) => b - a);
  return {
    rules: {
      passportMinMonths: r.passport_min_months,
      passportBands: sorted(r.passport_bands),
      ghanaBands: sorted(r.ghana_bands),
      maxAttempts: r.max_attempts,
      lockMinutes: r.lock_minutes,
      idleMinutes: r.idle_minutes,
    },
    updatedAt: r.updated_at,
    updatedBy: r.updated_by ?? undefined,
  };
}

/** The rules, read as the signed-in person. Cached per request. */
export const getAgencyRules = cache(async (): Promise<SavedRules> => readRules(await createUserClient()));

/** The rules, read with the server's secret key: for the sign-in steps, before anyone is signed in. */
export const getRulesWithSecretKey = cache(async (): Promise<AgencyRules> => (await readRules(createAdminClient())).rules);
