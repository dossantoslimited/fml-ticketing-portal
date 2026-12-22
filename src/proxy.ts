import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { INACTIVITY_LIMIT_MS, isInactive } from "@/domain/auth-policy";
import { LAST_SEEN_COOKIE, cookieOptions } from "@/lib/auth/cookies";

// Runs before every page request. These are quick first checks only: every page and
// data function checks the role again on the server, and the database checks it a third time.

// Pages anyone may open: the sign-in screens and the email-link landing page.
const PUBLIC_PATHS = ["/sign-in", "/auth/"];

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((prefix) => path.startsWith(prefix));

  // Not set up yet: send everyone to the sign-in page, which explains what is missing.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    return path.startsWith("/sign-in") ? NextResponse.next() : redirectTo(request, "/sign-in?reason=setup");
  }

  // Connect to Supabase with the browser-safe key, copying any refreshed session cookies onto the response.
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  // Check the session. This also refreshes it when it is close to expiring.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  // Signed out: sign-in pages are fine, anything else goes to sign-in and comes back afterwards.
  if (!claims) {
    if (isPublic) return response;
    const next = encodeURIComponent(path + request.nextUrl.search);
    return redirectTo(request, `/sign-in?next=${next}`);
  }

  // Idle for longer than the limit in Settings → Sign-in security: sign out and explain why.
  const now = Date.now();
  if (isInactive(request.cookies.get(LAST_SEEN_COOKIE)?.value, now, await idleLimitMs(supabase, now))) {
    await supabase.auth.signOut({ scope: "local" });
    const timedOut = withCookies(redirectTo(request, "/sign-in?reason=timeout"), response);
    timedOut.cookies.delete(LAST_SEEN_COOKIE);
    return timedOut;
  }

  // Still active: move the inactivity clock forward.
  response.cookies.set(LAST_SEEN_COOKIE, String(now), cookieOptions());

  // Sign-in screens work out for themselves which step comes next.
  if (isPublic) return response;

  // Password accepted but no authenticator code yet: nothing else is open until it is entered.
  if (claims.aal !== "aal2") return withCookies(redirectTo(request, "/sign-in/verify"), response);

  return response;
}

// The idle limit, read from the agency settings at most once a minute per server, not on every request.
let idleCache: { ms: number; readAt: number } | undefined;
async function idleLimitMs(supabase: ReturnType<typeof createServerClient>, now: number): Promise<number> {
  if (idleCache && now - idleCache.readAt < 60_000) return idleCache.ms;
  const { data } = await supabase.from("agency_settings").select("idle_minutes").eq("id", 1).maybeSingle();
  const minutes = Number(data?.idle_minutes);
  const ms = Number.isInteger(minutes) && minutes >= 5 && minutes <= 60 ? minutes * 60_000 : INACTIVITY_LIMIT_MS;
  idleCache = { ms, readAt: now };
  return ms;
}

// Builds a redirect to a path on this site.
function redirectTo(request: NextRequest, to: string) {
  return NextResponse.redirect(new URL(to, request.url));
}

// Carries refreshed session cookies over to a redirect, so the browser does not lose them.
function withCookies(target: NextResponse, source: NextResponse) {
  for (const cookie of source.cookies.getAll()) target.cookies.set(cookie);
  return target;
}

// Run on every path except static files and images.
export const config = {
  matcher: ["/((?!_next/static|_next/image|ocr/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
