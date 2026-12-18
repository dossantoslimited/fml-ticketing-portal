import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = { title: "Sign in" };

// Frame shared by every sign-in screen: a centred card with the company name.
export default function SignInLayout({ children }: LayoutProps<"/sign-in">) {
  return (
    <div className="flex min-h-screen items-start justify-center bg-page px-4 py-10 sm:items-center">
      <main className="w-full max-w-[420px] rounded-xl border border-line bg-white p-6 sm:p-8">
        {/* Company logo. */}
        <Logo className="mb-6" />
        {children}
      </main>
    </div>
  );
}
