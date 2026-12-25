"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { canAccess, type StaffRole } from "@/domain/auth-policy";
import { cn } from "@/lib/format";
import { searchPersonnel } from "@/server/accounts/search";
import { signOut } from "@/server/auth/actions/sign-out";
import { NAV_GROUPS } from "./nav-items";

// Left-hand menu. On wide screens it stays fixed; on narrow screens it folds behind a Menu button.
export function Sidebar({ userName, userRole, role }: { userName: string; userRole: string; role?: StaffRole }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  // Highlights the entry for the current page ("/" only matches exactly).
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  // Only the groups and entries this role may open. While the role is loading, the menu is empty.
  const groups = role
    ? NAV_GROUPS.map((group) => ({ ...group, items: group.items.filter((item) => canAccess(role, item.area)) })).filter((group) => group.items.length > 0)
    : [];

  return (
    <nav aria-label="Main navigation" className="w-full bg-nav text-nav-text lg:h-screen">
      <div className="flex flex-col gap-4 px-3.5 py-2.5 lg:h-screen lg:overflow-y-auto lg:py-5">
        {/* Logo, and the Menu button that only appears on narrow screens. */}
        <div className="flex items-center gap-2.5">
          <Link href="/" aria-label="Fourche Maline Ticketing System, go to Home" className="px-1.5 no-underline">
            <Logo tone="light" />
          </Link>
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="main-menu"
            onClick={() => setMenuOpen((open) => !open)}
            className="ml-auto inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-nav-field-line bg-nav-field px-3 text-[13px] font-semibold text-white lg:hidden"
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
            Menu
          </button>
        </div>

        <div id="main-menu" className={cn("flex-1 flex-col gap-4 pb-2.5 lg:flex lg:pb-0", menuOpen ? "flex" : "hidden")}>
          {/* Finds a person by name or company, or by an exact passport or Ghana Card number. */}
          {role && canAccess(role, "accounts") ? (
          <form action={searchPersonnel} role="search" onSubmit={() => setMenuOpen(false)}>
          <label className="flex min-h-[38px] items-center gap-2 rounded-lg border border-nav-field-line bg-nav-field px-2.5 focus-within:border-nav-sub">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9AA8BC" strokeWidth={2} strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              name="q"
              maxLength={100}
              autoComplete="off"
              aria-label="Search any personnel by name, company or passport number"
              placeholder="Name, company, passport"
              className="min-w-0 flex-1 border-0 bg-transparent text-[13px] text-white outline-none placeholder:text-nav-sub"
            />
          </label>
          </form>
          ) : null}

          {/* Menu groups and their entries. */}
          {groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-0.5">
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold tracking-[0.08em] text-nav-label uppercase">{group.label}</div>
              {group.items.map((item) => {
                const base = "flex min-h-[38px] items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium no-underline";

                // Not built yet: shown greyed out with "Soon", not clickable.
                if (!item.ready) {
                  return (
                    <span key={item.href} aria-disabled="true" title="Not built yet" className={cn(base, "cursor-not-allowed text-nav-text/45")}>
                      <MenuIcon path={item.icon} />
                      <span className="flex-1">{item.label}</span>
                      <span className="text-[11px] font-semibold text-nav-label">Soon</span>
                    </span>
                  );
                }

                // A working link; closes the folded menu on narrow screens after a tap.
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMenuOpen(false)}
                    className={cn(base, active ? "bg-nav-active text-white" : "text-nav-text hover:bg-nav-hover hover:text-white")}
                  >
                    <MenuIcon path={item.icon} />
                    <span className="flex-1">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          ))}

          {/* Signed-in person and the sign-out button. */}
          <div className="mt-auto flex items-center gap-2.5 border-t border-nav-active px-1.5 pt-3.5">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-[13px] font-semibold text-white">{userName}</span>
              <span className="text-xs text-nav-sub">{userRole}</span>
            </span>
            {role ? (
              <form action={signOut}>
                <button type="submit" aria-label="Sign out" title="Sign out" className="flex cursor-pointer rounded-lg p-2 text-nav-sub hover:bg-nav-hover hover:text-white">
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                  </svg>
                </button>
              </form>
            ) : null}
          </div>
        </div>
      </div>
    </nav>
  );
}

// One menu icon, drawn from its outline path.
function MenuIcon({ path }: { path: string }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="flex-none">
      <path d={path} />
    </svg>
  );
}
