import { Suspense } from "react";
import { Sidebar } from "@/components/shell/sidebar";
import { SidebarPlaceholder } from "@/components/shell/sidebar-placeholder";
import { ROLE_LABEL } from "@/domain/auth-policy";
import { requireStaff } from "@/lib/auth/session";

/** Staff app shell: the sidebar stays fixed and only the content area scrolls. Narrow screens stack them. */
export default function StaffLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col bg-page lg:h-screen lg:flex-row lg:overflow-hidden">
      <div className="flex-none lg:h-screen lg:w-62">
        <Suspense fallback={<SidebarPlaceholder />}>
          <SignedInSidebar />
        </Suspense>
      </div>
      <main id="content" className="relative flex min-w-0 flex-1 flex-col gap-5 px-4 pt-5 pb-8 lg:h-screen lg:overflow-y-auto lg:px-8 lg:pt-6 lg:pb-10 [&>*]:flex-none">
        {children}
      </main>
    </div>
  );
}

// Checks the person is fully signed in, then shows the menu for their role.
async function SignedInSidebar() {
  const staff = await requireStaff();
  return <Sidebar userName={staff.fullName} userRole={ROLE_LABEL[staff.role]} role={staff.role} />;
}
