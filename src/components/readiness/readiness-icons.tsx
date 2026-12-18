import type { CheckResult, ReadinessKey } from "@/domain/readiness";

// Outline shapes for the four status icons.
const PATHS = {
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.2l2.4 2.4 4.6-4.8" />
    </>
  ),
  alert: (
    <>
      <path d="M10.3 4.2L2.8 17.5A2 2 0 004.5 20.5h15a2 2 0 001.7-3L13.7 4.2a2 2 0 00-3.4 0z" />
      <path d="M12 9.5v4M12 17h.01" />
    </>
  ),
  cross: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

// Which icon goes with each overall status and each check result.
export const READINESS_ICON: Record<ReadinessKey, IconName> = { ready: "check", action: "alert", not_ready: "cross", pending: "clock" };
export const CHECK_ICON: Record<CheckResult, IconName> = { passed: "check", review: "alert", failed: "cross", pending: "clock" };

// Draws one status icon at the given size. Hidden from screen readers: the text says the same.
export function StatusIcon({ name, size = 14 }: { name: IconName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="flex-none">
      {PATHS[name]}
    </svg>
  );
}
