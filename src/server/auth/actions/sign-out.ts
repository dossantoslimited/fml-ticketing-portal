"use server";

import { redirect } from "next/navigation";
import { getSignInState } from "@/lib/auth/session";
import { logActivity } from "@/server/activity-log";
import { endSession } from "./shared";

// Signs the person out on this device and returns to the sign-in page.
export async function signOut(): Promise<void> {
  // Note who it was before the session is gone, for the activity log.
  const state = await getSignInState();

  // End the session and clear our cookies.
  await endSession();
  if (state) await logActivity({ action: "auth.signed_out", actor: state.userId });

  redirect("/sign-in?reason=signed-out");
}
