"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, errMessage } from "@/lib/api-client";
import { SEASONALITIES, SEASONALITY_LABEL, STATUSES, STATUS_LABEL } from "@/lib/constants";
import { dzd, pct, shortDate } from "@/lib/format";
import type { CategoryDTO, ProductListResult } from "@/lib/types";
import { Notice, ScoreBadge, Spinner, StatusBadge, Thumb } from "./ui";

const FILTER_KEYS = ["q", "categoryId", "status", "seasonality", "solvesProblem", "minScore", "sort", "dir", "page"] as const;

export function ProductList({ categories }: { categories: CategoryDTO[] }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [data, setData] = useState<ProductListResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(sp.get("q") ?? "");
  const [exportOpen, setExportOpen] = useState(false);
  const seq = useRef(0);
  const menuRef = useRef<HTMLDivElement>(null);

  // close the export menu on outside click or Escape
  useEffect(() => {
    if (!exportOpen) return;
    const down = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setExportOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setExportOpen(false); };
    document.addEventListener("mousedown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [exportOpen]);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    for (const k of FILTER_KEYS) { const v = sp.get(k); if (v) p.set(k, v); }
    return p.toString();
  }, [sp]);

  const setParam = useCallback((patch: Record<string, string | null>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    if (!("page" in patch)) p.delete("page");
    router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false });
  }, [sp, router, path]);

  // debounce search typing into the URL
  useEffect(() => {
    if ((sp.get("q") ?? "") === search.trim()) return;
    const t = setTimeout(() => setParam({ q: search.trim() || null }), 300);
    return () => clearTimeout(t);
  }, [search, sp, setParam]);

  useEffect(() => {
    const id = ++seq.current;
    setLoading(true);
    api<ProductListResult>("GET", `/api/products?${query}`)
      .then((r) => { if (id === seq.current) { setData(r); setError(""); } })
      .catch((e) => id === seq.current && setError(errMessage(e)))
      .finally(() => id === seq.current && setLoading(false));
  }, [query]);

  const filtered = FILTER_KEYS.some((k) => !["sort", "dir", "page"].includes(k) && sp.get(k));
  const sort = sp.get("sort") ?? "updated";
  const dir = sp.get("dir") ?? "desc";
  const exportQs = (() => { const p = new URLSearchParams(query); p.delete("page"); p.delete("sort"); p.delete("dir"); return p.toString(); })();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">Products</h1><p className="text-sm text-slate-500">{data ? `${data.total} product${data.total === 1 ? "" : "s"}${filtered ? " match your filters" : ""}` : "Loading…"}</p></div>
        <div className="flex gap-2">
          <div className="relative" ref={menuRef}>
            <button className="btn btn-secondary" onClick={() => setExportOpen((o) => !o)} aria-expanded={exportOpen} aria-haspopup="menu">Export ▾</button>
            {exportOpen && (
              <div role="menu" className="absolute right-0 z-20 mt-1 w-56 rounded-lg border border-slate-200 bg-white p-1 shadow-lg">
                <p className="px-3 py-1.5 text-[11px] text-slate-500">Exports the {filtered ? "filtered" : "full"} list</p>
                {[["csv", "CSV (UTF-8, Excel-ready)"], ["xlsx", "Excel (.xlsx)"], ["pdf", "PDF summary report"]].map(([f, label]) => (
                  <a key={f} role="menuitem" href={`/api/export?format=${f}${exportQs ? `&${exportQs}` : ""}`} onClick={() => setExportOpen(false)} className="block rounded px-3 py-2 text-sm font-medium hover:bg-slate-100">{label}</a>
                ))}
              </div>
            )}
          </div>
          <Link href="/products/new" className="btn btn-primary">+ Add product</Link>
        </div>
      </div>

      <div className="card card-pad grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="f-q">Search</label>
          <input id="f-q" className="input" placeholder="Name (FR/AR), supplier, tag…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select id="f-cat" label="Category" value={sp.get("categoryId")} onChange={(v) => setParam({ categoryId: v })} options={[["", "All"], ["none", "Uncategorised"], ...categories.map((c) => [c.id, c.name] as [string, string])]} />
        <Select id="f-status" label="Status" value={sp.get("status")} onChange={(v) => setParam({ status: v })} options={[["", "All"], ...STATUSES.map((s) => [s, STATUS_LABEL[s]] as [string, string])]} />
        <Select id="f-season" label="Seasonality" value={sp.get("seasonality")} onChange={(v) => setParam({ seasonality: v })} options={[["", "All"], ...SEASONALITIES.filter((s) => s !== "UNKNOWN").map((s) => [s, SEASONALITY_LABEL[s]] as [string, string])]} />
        <Select id="f-prob" label="Solves a problem" value={sp.get("solvesProblem")} onChange={(v) => setParam({ solvesProblem: v })} options={[["", "Any"], ["true", "Yes"], ["false", "No"]]} />
        <Select id="f-min" label="Min score" value={sp.get("minScore")} onChange={(v) => setParam({ minScore: v })} options={[["", "Any"], ["40", "40+"], ["60", "60+"], ["75", "75+"]]} />
        <Select id="f-sort" label="Sort by" value={`${sort}:${dir}`} onChange={(v) => { const [s, d] = (v ?? "updated:desc").split(":"); setParam({ sort: s === "updated" && d === "desc" ? null : s, dir: s === "updated" && d === "desc" ? null : d }); }}
          options={[["updated:desc", "Recently updated"], ["created:desc", "Newest"], ["score:desc", "Score (high → low)"], ["margin:desc", "Margin (high → low)"], ["profit:desc", "Profit (high → low)"], ["name:asc", "Name (A → Z)"]]} />
        <div className="flex items-end">{filtered && <button className="btn btn-secondary w-full" onClick={() => { setSearch(""); router.replace(path); }}>Clear filters</button>}</div>
      </div>

      {error && <Notice kind="error">{error}</Notice>}

      <div className="relative">
        {loading && <div className="absolute right-3 top-3 text-teal-700"><Spinner /></div>}
        {data && data.items.length === 0 && (
          <div className="card card-pad py-12 text-center">
            <p className="font-semibold">{filtered ? "No products match these filters" : "No products yet"}</p>
            <p className="mt-1 text-sm text-slate-500">{filtered ? "Try removing a filter or searching for something else." : "Add your first product idea to start researching."}</p>
            {!filtered && <Link href="/products/new" className="btn btn-primary mt-4">Add product</Link>}
          </div>
        )}
        {data && data.items.length > 0 && (
          <>
            <div className="card hidden overflow-x-auto md:block">
              <table className="w-full min-w-[820px] text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr><th className="px-4 py-2.5">Product</th><th className="px-3 py-2.5">Category</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5">Score</th><th className="px-3 py-2.5 text-right">Price</th><th className="px-3 py-2.5 text-right">Net profit</th><th className="px-3 py-2.5 text-right">Margin</th><th className="px-3 py-2.5">Updated</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <Link href={`/products/${p.id}`} className="flex items-center gap-3">
                          <Thumb src={p.imageUrl} alt="" />
                          <span className="min-w-0"><span className="block truncate font-semibold text-slate-900">{p.nameFr}</span>{p.nameAr && <span dir="rtl" className="block truncate text-xs text-slate-500">{p.nameAr}</span>}</span>
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{p.category?.name ?? "—"}</td>
                      <td className="px-3 py-2.5"><StatusBadge status={p.status} /></td>
                      <td className="px-3 py-2.5"><ScoreBadge score={p.score} coverage={p.scoreCoverage} /></td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{dzd(p.sellingPriceDzd)}</td>
                      <td className={`px-3 py-2.5 text-right tabular-nums ${p.netProfitDzd != null && p.netProfitDzd < 0 ? "text-red-600" : ""}`}>{dzd(p.netProfitDzd)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{pct(p.netMarginPct)}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-slate-500">{shortDate(p.updatedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="space-y-3 md:hidden">
              {data.items.map((p) => (
                <li key={p.id}>
                  <Link href={`/products/${p.id}`} className="card card-pad flex gap-3">
                    <Thumb src={p.imageUrl} alt="" className="h-16 w-16" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.nameFr}</span>
                      {p.nameAr && <span dir="rtl" className="block truncate text-xs text-slate-500">{p.nameAr}</span>}
                      <span className="mt-1 flex flex-wrap items-center gap-2"><StatusBadge status={p.status} /><span className="text-xs text-slate-500">{p.category?.name}</span></span>
                      <span className="mt-1 block text-xs text-slate-600">{dzd(p.sellingPriceDzd)} · profit {dzd(p.netProfitDzd)} · {pct(p.netMarginPct)}</span>
                    </span>
                    <ScoreBadge score={p.score} coverage={p.scoreCoverage} />
                  </Link>
                </li>
              ))}
            </ul>

            {data.pages > 1 && (
              <nav className="mt-4 flex items-center justify-between" aria-label="Pagination">
                <button className="btn btn-secondary btn-sm" disabled={data.page <= 1} onClick={() => setParam({ page: String(data.page - 1) })}>← Previous</button>
                <span className="text-sm text-slate-500">Page {data.page} of {data.pages}</span>
                <button className="btn btn-secondary btn-sm" disabled={data.page >= data.pages} onClick={() => setParam({ page: String(data.page + 1) })}>Next →</button>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Select({ id, label, value, onChange, options }: { id: string; label: string; value: string | null; onChange: (v: string | null) => void; options: [string, string][] }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <select id={id} className="input" value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}
