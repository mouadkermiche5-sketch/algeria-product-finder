"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api-client";

const NAV = [
  { href: "/", label: "Dashboard", icon: "M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10" },
  { href: "/products", label: "Products", icon: "M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" },
  { href: "/products/new", label: "Add product", icon: "M12 5v14M5 12h14" },
  { href: "/settings", label: "Settings", icon: "M10.3 4.3a1 1 0 011.4 0l.7.7a1 1 0 001 .2l1-.3a1 1 0 011.2.7l.2 1a1 1 0 00.7.8l1 .3a1 1 0 01.7 1.2l-.3 1a1 1 0 00.2 1l.7.7a1 1 0 010 1.4l-.7.7a1 1 0 00-.2 1l.3 1a1 1 0 01-.7 1.2l-1 .3a1 1 0 00-.7.8l-.2 1a1 1 0 01-1.2.7l-1-.3a1 1 0 00-1 .2l-.7.7a1 1 0 01-1.4 0l-.7-.7a1 1 0 00-1-.2l-1 .3a1 1 0 01-1.2-.7l-.2-1a1 1 0 00-.7-.8l-1-.3a1 1 0 01-.7-1.2l.3-1a1 1 0 00-.2-1l-.7-.7a1 1 0 010-1.4l.7-.7a1 1 0 00.2-1l-.3-1a1 1 0 01.7-1.2l1-.3a1 1 0 00.7-.8l.2-1a1 1 0 011.2-.7l1 .3a1 1 0 001-.2zM12 9a3 3 0 100 6 3 3 0 000-6z" },
];

function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}

export function Shell({ user, children }: { user: { name: string; email: string }; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/" ? path === "/" : href === "/products" ? path === "/products" || (path.startsWith("/products/") && path !== "/products/new") : path.startsWith(href));

  async function logout() {
    await api("POST", "/api/auth/logout").catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  const nav = (
    <nav className="flex flex-1 flex-col gap-1 p-3" aria-label="Main">
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active(n.href) ? "page" : undefined}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition ${active(n.href) ? "bg-teal-50 text-teal-800" : "text-slate-600 hover:bg-slate-100"}`}>
          <Icon d={n.icon} /> {n.label}
        </Link>
      ))}
      <div className="mt-auto border-t border-slate-200 pt-3">
        <p className="truncate px-3 text-sm font-semibold text-slate-800">{user.name}</p>
        <p className="truncate px-3 text-xs text-slate-500">{user.email}</p>
        <button onClick={logout} className="mt-2 w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-600 hover:bg-slate-100">Sign out</button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen lg:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <Brand />
        {nav}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <Brand compact />
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label="Toggle menu" className="rounded-lg border border-slate-300 p-2">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d={open ? "M6 6l12 12M18 6L6 18" : "M4 7h16M4 12h16M4 17h16"} /></svg>
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-20 pt-[57px] lg:hidden">
          <div className="absolute inset-0 bg-slate-900/30" onClick={() => setOpen(false)} />
          <div className="relative flex h-full w-64 flex-col bg-white shadow-xl">{nav}</div>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}

function Brand({ compact }: { compact?: boolean }) {
  return (
    <Link href="/" className={`flex items-center gap-2.5 ${compact ? "" : "border-b border-slate-200 px-4 py-4"}`}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 text-white">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.3-4.3" /></svg>
      </span>
      <span className="leading-tight"><span className="block text-sm font-extrabold text-slate-900">Product Finder AI</span><span className="block text-[11px] font-semibold text-teal-700">Algeria</span></span>
    </Link>
  );
}
