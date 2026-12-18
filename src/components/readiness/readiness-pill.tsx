"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CHECK_LABEL, type ReadinessCheck, type ReadinessKey, type Readiness } from "@/domain/readiness";
import { cn, formatDateTime } from "@/lib/format";
import { CHECK_ICON, READINESS_ICON, StatusIcon } from "./readiness-icons";

// Colours for each status. The border darkens on hover and while the popover is open.
const PILL: Record<ReadinessKey, string> = {
  ready: "bg-ok-bg text-ok hover:border-ok-line aria-expanded:border-ok-line",
  action: "bg-warn-bg text-warn hover:border-warn-line aria-expanded:border-warn-line",
  not_ready: "bg-bad-bg text-bad hover:border-bad-line aria-expanded:border-bad-line",
  pending: "bg-na-bg text-na hover:border-na-line aria-expanded:border-na-line",
};

// Text colour for each check result.
const RESULT_TEXT = { passed: "text-ok", failed: "text-bad", review: "text-warn", pending: "text-na" } as const;

// What the pill needs: who, which trip, and the readiness result.
export interface ReadinessPillProps {
  passengerName: string;
  route: string;
  departsAt: string;
  readiness: Readiness & { checks: ReadinessCheck[]; assessedAt?: string };
}

/** Static version, used inside the popover heading. */
function PillFace({ readiness, small }: { readiness: Readiness; small?: boolean }) {
  return (
    <>
      <StatusIcon name={READINESS_ICON[readiness.key]} size={small ? 13 : 14} />
      <span>{readiness.label}</span>
    </>
  );
}

// Popover width and its distance from the pill, in pixels.
const WIDTH = 344;
const GAP = 6;

// Coloured status pill. Clicking it opens a popover listing the three checks and what to do next.
export function ReadinessPill({ passengerName, route, departsAt, readiness }: ReadinessPillProps) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  // Closes the popover, optionally returning keyboard focus to the pill.
  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setPos(null);
    if (returnFocus) trigger.current?.focus();
  }, []);

  // Place the panel under the pill, or above it when there is no room below.
  useLayoutEffect(() => {
    if (!open || !trigger.current) return;
    const b = trigger.current.getBoundingClientRect();
    const height = panel.current?.offsetHeight ?? 360;
    const left = Math.min(Math.max(12, b.right - WIDTH), window.innerWidth - WIDTH - 12);
    const fitsBelow = b.bottom + GAP + height <= window.innerHeight - 8;
    setPos(fitsBelow || b.top < height ? { top: b.bottom + GAP, left } : { bottom: window.innerHeight - b.top + GAP, left });
  }, [open]);

  // Move focus into the panel once it is placed and visible (a hidden element cannot take focus).
  useEffect(() => {
    if (open && pos) panel.current?.focus();
  }, [open, pos]);

  // While open: Escape, a click elsewhere, scrolling or resizing closes it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(true);
    };
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !trigger.current?.contains(t)) close(false);
    };
    const onMove = (e: Event) => {
      if (e.target instanceof Node && panel.current?.contains(e.target)) return;
      close(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [open, close]);

  // The "To resolve" list: next steps for every check that has not passed.
  const todo = readiness.checks.filter((c) => c.result !== "passed" && c.todo).map((c) => c.todo!);

  return (
    <>
      {/* The pill itself. */}
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`Travel readiness for ${passengerName}: ${readiness.label}. Show checks`}
        title="Show checks"
        onClick={() => (open ? close(false) : setOpen(true))}
        className={cn(
          "inline-flex h-[26px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent pr-2.5 pl-2 text-[12.5px] leading-none font-semibold",
          PILL[readiness.key],
        )}
      >
        <PillFace readiness={readiness} />
      </button>

      {/* The popover, drawn at the end of the page so tables cannot clip it. */}
      {open &&
        createPortal(
          <div
            ref={panel}
            id={id}
            role="dialog"
            aria-label={`Travel readiness for ${passengerName}`}
            tabIndex={-1}
            style={{ width: WIDTH, top: pos?.top, bottom: pos?.bottom, left: pos?.left ?? -9999, visibility: pos ? "visible" : "hidden" }}
            className="fixed z-50 max-w-[calc(100vw-24px)] rounded-[10px] border border-[#dde2e9] bg-white text-[13px] text-body shadow-[0_10px_28px_rgba(14,26,43,0.14)] outline-none"
          >
            <div className="flex items-start justify-between gap-3 px-4 pt-3.5 pb-2.5">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-xs font-semibold text-muted">Travel readiness</span>
                <strong className="text-sm text-ink">{passengerName}</strong>
                <span className="text-xs text-muted">
                  {route}, departs {formatDateTime(departsAt)}
                </span>
              </div>
              <span className={cn("inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full pr-2 pl-[7px] text-xs font-semibold", PILL[readiness.key])}>
                <PillFace readiness={readiness} small />
              </span>
            </div>

            {/* One-line summary, then each check with its result and note. */}
            <p className="px-4 pb-1.5">{readiness.summary}</p>

            <ul aria-label="Required checks" className="px-4">
              {readiness.checks.map((c) => (
                <li key={c.id} className="grid grid-cols-[18px_1fr_auto] items-start gap-x-2.5 gap-y-0.5 border-t border-line-soft py-2.5 first:border-t-0">
                  <span className={cn("mt-px", RESULT_TEXT[c.result])}>
                    <StatusIcon name={CHECK_ICON[c.result]} size={16} />
                  </span>
                  <b className="font-semibold text-ink">{c.name}</b>
                  <span className={cn("text-xs font-semibold whitespace-nowrap", RESULT_TEXT[c.result])}>{CHECK_LABEL[c.result]}</span>
                  <span className="col-span-2 col-start-2 text-xs leading-snug text-muted">{c.note}</span>
                </li>
              ))}
            </ul>

            {todo.length > 0 && (
              <div className="mx-4 mt-1 rounded-lg bg-page px-3 py-2.5">
                <div className="mb-1 text-xs font-semibold text-ink">To resolve</div>
                <ul className="flex list-disc flex-col gap-1 pl-4 text-xs leading-snug">
                  {todo.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="px-4 pt-3 pb-3.5 text-xs text-muted">
              {readiness.assessedAt ? `Assessed ${formatDateTime(readiness.assessedAt)}` : "Worked out from the latest document and booking records."}
            </p>
          </div>,
          document.body,
        )}
    </>
  );
}
