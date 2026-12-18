import Image from "next/image";
import { cn } from "@/lib/format";
import logo from "@/assets/fourche-maline-logo.png";

// The Fourche Maline flame with the system name beside it.
// "tone" picks the text colours: dark text on light backgrounds, light text on the dark menu.
export function Logo({ tone = "dark", className }: { tone?: "dark" | "light"; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      {/* The flame. Its text label sits beside it, so the image itself is decorative. */}
      <Image src={logo} alt="" width={28} height={38} priority unoptimized className="h-[38px] w-auto flex-none" />

      {/* Company and system name. */}
      <span className="flex flex-col">
        <span className={cn("text-base leading-tight font-bold", tone === "light" ? "text-white" : "text-ink")}>Fourche Maline</span>
        <span className={cn("text-xs", tone === "light" ? "text-nav-sub" : "text-muted")}>Ticketing System</span>
      </span>
    </span>
  );
}
