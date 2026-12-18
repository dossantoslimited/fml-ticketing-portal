// Display formats from the design system. Accra keeps GMT all year.
const TZ = "Africa/Accra";

// One formatter per style, created once and reused.
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: TZ });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
const longFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });

/** 28 Nov 2026 */
export const formatDate = (iso: string) => dateFmt.format(new Date(iso));
/** 16 Dec 2026, 22:40 */
export const formatDateTime = (iso: string) => `${formatDate(iso)}, ${timeFmt.format(new Date(iso))}`;
/** 22:40 */
export const formatTime = (iso: string) => timeFmt.format(new Date(iso));
/** Monday 14 December 2026 */
export const formatLongDate = (iso: string) => longFmt.format(new Date(iso)).replace(",", "");

// Joins class names, skipping empty ones: cn("a", isOn && "b").
export const cn = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(" ");
