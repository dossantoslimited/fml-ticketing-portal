import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env/public";

// Supabase acting as the signed-in staff member, so the database's access rules apply.
// Create a new one for each request; never share it between requests.
export async function createUserClient() {
  // Reading cookies first marks the caller as per-request, so nothing here runs during the build.
  const cookieStore = await cookies();
  const env = publicEnv();

  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      // Give Supabase the session cookies from the request.
      getAll: () => cookieStore.getAll(),

      // Save refreshed session cookies. Pages cannot set cookies, so there the proxy does it instead.
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) cookieStore.set(name, value, options);
        } catch {
          // Called while rendering a page: safe to ignore.
        }
      },
    },
  });
}
