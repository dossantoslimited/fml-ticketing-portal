import { z } from "zod";

// Settings that are safe for the browser. Anything named NEXT_PUBLIC_ is copied into the
// JavaScript sent to every visitor, so only non-secret values belong here.

const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3000"),
});

export type PublicEnv = z.infer<typeof publicSchema>;

// Reads and checks the public settings, failing with a clear message if one is missing.
export function publicEnv(): PublicEnv {
  // Each variable is named in full so Next.js can inline it at build time.
  const parsed = publicSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
    throw new Error(`Supabase is not configured. Copy .env.example to .env.local and fill it in. Check: ${missing}`);
  }
  return parsed.data;
}

// Quick yes/no used to show "not set up yet" instead of crashing.
export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}
