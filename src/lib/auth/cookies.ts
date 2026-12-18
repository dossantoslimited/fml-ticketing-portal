// Cookie names and settings shared by the proxy, server actions and route handlers.
// No server-only import here, because the proxy also reads this file.

// Time of the last request, used for the 30-minute inactivity sign-out.
export const LAST_SEEN_COOKIE = "fm_last_seen";

// Email typed on "Forgot password", shown back once on the "Check your email" screen.
export const RESET_EMAIL_COOKIE = "fm_reset_to";

// Settings for our own cookies: hidden from page scripts, sent only over HTTPS when live.
export function cookieOptions(path = "/", maxAgeSeconds?: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path,
    ...(maxAgeSeconds ? { maxAge: maxAgeSeconds } : {}),
  };
}

// Only accepts paths on this site, so a crafted ?next= link cannot send staff elsewhere.
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.startsWith("/")) return null;
  if (raw.startsWith("//") || raw.startsWith("/\\")) return null;
  return raw;
}
