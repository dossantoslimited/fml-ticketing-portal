import { Suspense } from "react";
import { SettingsNav } from "@/components/settings/settings-nav";
import { Skeleton } from "@/components/ui/primitives";
import { getMyProfile } from "@/data/settings";

/** Settings: a list of settings pages on the left, the chosen page on the right. */
export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <aside className="flex-none rounded-xl border border-line bg-white p-3 lg:sticky lg:top-0 lg:w-60">
        <Suspense fallback={<Skeleton className="m-2 w-2/3" />}>
          <Nav />
        </Suspense>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-5">{children}</div>
    </div>
  );
}

async function Nav() {
  const me = await getMyProfile();
  return <SettingsNav role={me.role} email={me.email} />;
}
