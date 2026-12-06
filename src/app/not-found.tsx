import Link from "next/link";
export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-5xl font-extrabold text-teal-700">404</p>
      <p className="text-slate-600">That page doesn't exist, or you don't have access to it.</p>
      <Link href="/" className="btn btn-primary">Back to dashboard</Link>
    </main>
  );
}
