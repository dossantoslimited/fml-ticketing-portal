import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { LAST_SEEN_COOKIE, cookieOptions, safeNextPath } from "@/lib/auth/cookies";
import { createUserClient } from "@/lib/supabase/server";

// Landing page for links in emails (password reset). Swaps the one-time token for a session,
// then continues to the next page. A bad or used link goes to the "no longer valid" message.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNextPath(params.get("next")) ?? "/sign-in";
  const supabase = await createUserClient();

  // Supabase sends either a short code or a token hash, depending on the email template.
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  // Try whichever one arrived.
  let ok = false;
  if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  else if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;

  // Continue, starting the inactivity clock for the new session.
  const response = NextResponse.redirect(new URL(ok ? next : "/sign-in/forgot?expired=1", request.url));
  if (ok) response.cookies.set(LAST_SEEN_COOKIE, String(Date.now()), cookieOptions());
  return response;
}
