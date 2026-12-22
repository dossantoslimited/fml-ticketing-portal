import "server-only";
import { z } from "zod";
import { ACTIVITY_GROUPS, ACTIVITY_RANGES, actionLabel, detailNote, outcomeOf, rangeStart, recordOf, type ActivityGroup, type ActivityRange } from "@/domain/activity";
import { requireStaff } from "@/lib/auth/session";
import { createUserClient } from "@/lib/supabase/server";
import { ACTIVITY_PAGE_SIZE, type ActivityFilters, type ActivityPage } from "./activity-views";

const entry = z.object({
  id: z.number(),
  at: z.string(),
  actor: z.string().nullable(),
  action: z.string(),
  subject_type: z.string().nullable(),
  subject_id: z.string().nullable(),
  detail: z.record(z.string(), z.unknown()).nullable(),
});

/** Reads the filters from the page address, ignoring anything unexpected. */
export function activityFilters(params: Record<string, string | string[] | undefined>): ActivityFilters {
  const one = (k: string) => (typeof params[k] === "string" ? (params[k] as string) : "");
  const group = ACTIVITY_GROUPS.some((g) => g.id === one("type")) ? (one("type") as ActivityGroup) : "all";
  const range = ACTIVITY_RANGES.some((r) => r.id === one("range")) ? (one("range") as ActivityRange) : "7d";
  const user = one("user") === "none" || z.uuid().safeParse(one("user")).success ? one("user") : "all";
  const page = Math.max(1, Math.min(10000, Number.parseInt(one("page"), 10) || 1));
  return { group, user, range, page };
}

/**
 * One page of the activity log, newest first. Only IT can read the log (the database enforces
 * this too). Staff names come from staff profiles; passengers and trips appear only as references.
 */
export async function listActivity(f: ActivityFilters): Promise<ActivityPage> {
  await requireStaff("activity");
  const supabase = await createUserClient();

  let query = supabase.from("activity_log").select("id, at, actor, action, subject_type, subject_id, detail", { count: "exact" });
  const since = rangeStart(f.range, new Date());
  if (since) query = query.gte("at", since.toISOString());
  if (f.user === "none") query = query.is("actor", null);
  else if (f.user !== "all") query = query.eq("actor", f.user);
  if (f.group !== "all") {
    const prefixes = ACTIVITY_GROUPS.find((g) => g.id === f.group)?.prefixes ?? [];
    query = query.or(prefixes.map((p) => `action.like.${p}%`).join(","));
  }
  const from = (f.page - 1) * ACTIVITY_PAGE_SIZE;
  const [{ data, count, error }, { data: staff }] = await Promise.all([
    query.order("at", { ascending: false }).order("id", { ascending: false }).range(from, from + ACTIVITY_PAGE_SIZE - 1),
    supabase.from("staff_profiles").select("user_id, full_name").order("full_name"),
  ]);
  if (error) throw new Error(`activity_log read failed: ${error.code}`);

  const names = new Map((staff ?? []).map((s) => [s.user_id as string, s.full_name as string]));
  const rows = (data ?? []).flatMap((raw) => {
    const e = entry.safeParse(raw);
    if (!e.success) return [];
    const r = e.data;
    const record = recordOf(r.subject_type, r.subject_id);
    // Staff accounts are not passenger data, so their names can be shown.
    const staffName = r.subject_type === "staff" && r.subject_id ? names.get(r.subject_id) : undefined;
    return [
      {
        id: r.id,
        at: r.at,
        user: r.actor ? (names.get(r.actor) ?? "Former staff member") : "Not signed in",
        action: actionLabel(r.action),
        recordType: record.type,
        record: staffName ? `${staffName} (${record.ref})` : record.ref,
        note: detailNote(r.action, r.detail ?? {}),
        outcome: outcomeOf(r.action),
      },
    ];
  });
  const total = count ?? rows.length;
  return {
    rows,
    total,
    pages: Math.max(1, Math.ceil(total / ACTIVITY_PAGE_SIZE)),
    users: [...names].map(([id, name]) => ({ id, name })),
  };
}
