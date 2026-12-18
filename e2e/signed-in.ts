import { test } from "@playwright/test";

/**
 * Screens behind sign-in need a real Supabase project and a signed-in test account.
 * Two-step verification cannot be automated without the account's secret, so sign in once by hand
 * and save the session (see README, "End-to-end tests"), then set E2E_STORAGE_STATE to that file.
 * Without it these tests are skipped, not failed.
 */
export function signedIn() {
  const state = process.env.E2E_STORAGE_STATE;
  test.skip(!state, "Set E2E_STORAGE_STATE to a signed-in session file to run screens behind sign-in.");
  if (state) test.use({ storageState: state });
}
