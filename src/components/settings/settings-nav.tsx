"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { canAccess, type Area, type StaffRole } from "@/domain/auth-policy";
import { cn } from "@/lib/format";

const SECTIONS: { group: string; items: { label: string; href: string; area: Area }[] }[] = [
  {
    group: "Your settings",
    items: [
      { label: "My account", href: "/settings", area: "settings" },
      { label: "Password and verification", href: "/settings/security", area: "settings" },
    ],
  },
  {
    group: "Company settings",
    items: [
      { label: "Document rules", href: "/settings/rules", area: "agency_settings" },
      { label: "User management", href: "/settings/staff", area: "staff_accounts" },
      { label: "Sign-in security", href: "/settings/sign-in", area: "agency_settings" },
    ],
  },
];

/** The list of settings pages on the left. Each role sees only the pages it may open. */
export function SettingsNav({ role, email }: { role: StaffRole; email: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Settings" className="flex flex-col gap-4">
      {SECTIONS.map((s) => {
        const items = s.items.filter((i) => canAccess(role, i.area));
        if (!items.length) return null;
        return (
          <div key={s.group} className="flex flex-col gap-1">
            <span className="px-2.5 text-xs font-semibold tracking-wide text-muted uppercase">{s.group}</span>
            {s.group === "Your settings" ? <span className="px-2.5 pb-1 text-xs text-muted">{email}</span> : null}
            {items.map((i) => {
              const current = pathname === i.href;
              return (
                <Link
                  key={i.href}
                  href={i.href}
                  aria-current={current ? "page" : undefined}
                  className={cn("rounded-lg px-2.5 py-2 text-sm no-underline", current ? "bg-info-bg font-semibold text-action" : "text-body hover:bg-page")}
                >
                  {i.label}
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
