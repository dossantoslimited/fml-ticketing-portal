import { Logo } from "@/components/brand/logo";

/**
 * Shown in the menu's place while the signed-in person is checked.
 * It reads nothing from the address, so pages with ids in their address (like /clients/…) can still be prerendered.
 */
export function SidebarPlaceholder() {
  return (
    <div aria-hidden="true" className="w-full bg-nav lg:h-screen">
      <div className="px-5 py-2.5 lg:py-5">
        <Logo tone="light" />
      </div>
    </div>
  );
}
