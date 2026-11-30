import Link from "next/link";

export default function AdminForbidden() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-2xl font-semibold">403 — Access denied</h1>
      <p className="text-sm text-neutral-500">
        You&apos;re signed in, but this account doesn&apos;t have admin access.
      </p>
      <Link href="/" className="text-sm font-medium underline">
        Back to the store
      </Link>
    </main>
  );
}
