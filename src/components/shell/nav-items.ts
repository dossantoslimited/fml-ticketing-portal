import type { Area } from "@/domain/auth-policy";

// The main menu: groups, entries, icons and which role area each entry belongs to.

// Outline icon shapes (24×24), one per menu entry.
const ICON = {
  dashboard: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
  building: "M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4",
  people: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  person: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  plane: "M2 16l20-6-20-6 4 6zM6 10h8",
  sheet: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8M12 13v4",
  bell: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0",
  passport: "M5 2h14a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6M8 17h8",
  scan: "M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10",
  archive: "M21 8v13H3V8M1 3h22v5H1zM10 12h4",
  staff: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  activity: "M22 12h-4l-3 9L9 3l-3 9H2",
  settings: "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
};

export interface NavItem {
  label: string;
  href: string;
  icon: string;
  area: Area;
  // Screens not built yet stay visible so the structure is clear, but cannot be opened.
  ready: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

// The full menu, in display order. Each role only sees the entries its area list allows.
export const NAV_GROUPS: NavGroup[] = [
  { label: "Overview", items: [{ label: "Dashboard", href: "/", icon: ICON.dashboard, area: "dashboard", ready: true }] },
  {
    label: "Accounts",
    items: [
      { label: "Clients", href: "/clients", icon: ICON.building, area: "accounts", ready: true },
      { label: "Passengers", href: "/passengers", icon: ICON.people, area: "accounts", ready: true },
      { label: "Customers", href: "/customers", icon: ICON.person, area: "accounts", ready: true },
    ],
  },
  {
    label: "Documents",
    items: [
      { label: "Documents", href: "/documents", icon: ICON.passport, area: "documents", ready: true },
      { label: "Document intake", href: "/intake", icon: ICON.scan, area: "documents", ready: true },
    ],
  },
  {
    label: "Travel",
    items: [
      { label: "Trips", href: "/trips", icon: ICON.plane, area: "trips", ready: true },
      { label: "Itinerary imports", href: "/imports", icon: ICON.sheet, area: "imports", ready: false },
      { label: "Reminders", href: "/reminders", icon: ICON.bell, area: "reminders", ready: false },
    ],
  },
  {
    label: "Admin",
    items: [
      { label: "Retention review", href: "/retention", icon: ICON.archive, area: "retention", ready: false },
      { label: "Activity log", href: "/activity", icon: ICON.activity, area: "activity", ready: true },
      { label: "Staff and access", href: "/settings/staff", icon: ICON.staff, area: "staff_accounts", ready: true },
      { label: "Settings", href: "/settings", icon: ICON.settings, area: "settings", ready: false },
    ],
  },
];
