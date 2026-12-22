import { cn } from "@/lib/format";

/** The five steps of adding a document, as on the design. */
export const INTAKE_STEPS = ["1. Person", "2. Upload", "3. Read", "4. Verify", "5. Saved"] as const;

/** Progress bar: finished steps in green, the current one dark, later ones grey. */
export function IntakeSteps({ current }: { current: number }) {
  return (
    <ol aria-label="Progress" className="flex flex-wrap gap-1.5">
      {INTAKE_STEPS.map((label, i) => (
        <li
          key={label}
          aria-current={i === current ? "step" : undefined}
          className={cn(
            "rounded-full px-3 py-1 text-xs font-semibold",
            i < current ? "bg-ok-bg text-ok" : i === current ? "bg-nav text-white" : "bg-line-soft text-na",
          )}
        >
          {label}
        </li>
      ))}
    </ol>
  );
}
