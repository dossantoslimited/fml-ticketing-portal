import type { StaffFormState } from "@/server/staff/form-state";

/** The error or confirmation from the last change. */
export function ResultMessage({ state }: { state: StaffFormState }) {
  if (state.error) {
    return (
      <p role="alert" className="rounded-lg bg-bad-bg px-3.5 py-2.5 text-[13px] text-bad-ink">
        {state.error}
      </p>
    );
  }
  if (state.saved) {
    return (
      <p role="status" className="rounded-lg bg-ok-bg px-3.5 py-2.5 text-[13px] text-ok">
        {state.saved}
      </p>
    );
  }
  return null;
}
