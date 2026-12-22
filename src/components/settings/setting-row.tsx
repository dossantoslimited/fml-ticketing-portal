import type { ReactNode } from "react";

/** One setting: its name and explanation on the left, the control on the right. */
export function SettingRow({ title, detail, children, id }: { title: ReactNode; detail?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
      <div className="flex min-w-[220px] flex-1 flex-col gap-0.5">
        <b id={id} className="text-sm">
          {title}
        </b>
        {detail ? <span className="text-xs text-muted">{detail}</span> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** A titled group of settings in a box. */
export function SettingGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className="flex flex-col divide-y divide-line-soft rounded-xl border border-line bg-white">{children}</div>
    </section>
  );
}

/** "Fixed by policy" tag for settings nobody can change here. */
export function FixedTag() {
  return <span className="rounded-full bg-na-bg px-2.5 py-1 text-xs font-semibold text-na">Fixed by policy</span>;
}
