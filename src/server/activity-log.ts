import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// One entry in the append-only activity log.
// Never put document numbers, passwords, codes or email addresses in `detail`.
export interface ActivityEntry {
  action: string;
  actor?: string | null;
  subjectType?: string;
  subjectId?: string;
  detail?: Record<string, string | number | boolean>;
}

// Writes an entry. A logging failure is reported on the server but never blocks the person's action.
export async function logActivity(entry: ActivityEntry): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from("activity_log")
      .insert({
        action: entry.action,
        actor: entry.actor ?? null,
        subject_type: entry.subjectType ?? null,
        subject_id: entry.subjectId ?? null,
        detail: entry.detail ?? {},
      });

    // Log the error code only: no personal data in server logs.
    if (error) console.error("activity_log insert failed", { action: entry.action, code: error.code });
  } catch {
    console.error("activity_log insert failed", { action: entry.action });
  }
}
