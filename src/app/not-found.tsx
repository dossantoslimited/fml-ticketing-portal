import Link from "next/link";

// Shown for any address that does not exist.
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-page px-4">
      <div className="flex max-w-md flex-col gap-3 rounded-xl border border-line bg-white p-8">
        <h1 className="text-xl font-bold">Page not found</h1>
        <p className="text-muted">This page does not exist or has moved. Check the address, or go back to the dashboard.</p>
        <Link href="/" className="font-semibold text-action">
          Go to the dashboard
        </Link>
      </div>
    </main>
  );
}
