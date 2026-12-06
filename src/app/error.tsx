"use client";
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="text-xl font-extrabold">Something went wrong</p>
      <p className="max-w-md text-sm text-slate-600">The page failed to load. Your data is safe. Try again, and if it keeps happening check the server logs.</p>
      <button onClick={reset} className="btn btn-primary">Try again</button>
    </main>
  );
}
