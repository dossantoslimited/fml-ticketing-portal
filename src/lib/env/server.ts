// This import makes the build fail if any browser code ever imports this file,
// so the secret key can never end up in the JavaScript sent to visitors.
import "server-only";

import { parseEmailDomains } from "@/domain/auth-policy";

// The email domains allowed to sign in, from ALLOWED_EMAIL_DOMAINS. Empty means nobody can sign in.
export function allowedEmailDomains(): string[] {
  return parseEmailDomains(process.env.ALLOWED_EMAIL_DOMAINS);
}

// Returns the Supabase secret key. It must never be renamed with a NEXT_PUBLIC_ prefix.
export function supabaseSecretKey(): string {
  const key = process.env.SUPABASE_SECRET_KEY;

  // Fail loudly on the server rather than sending half-working requests.
  if (!key || key.length < 20) {
    throw new Error("SUPABASE_SECRET_KEY is missing. Add it to .env.local (local) or as a secret in Cloudflare (live).");
  }
  return key;
}
