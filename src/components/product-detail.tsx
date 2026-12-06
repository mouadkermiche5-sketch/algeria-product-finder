"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, errMessage } from "@/lib/api-client";
import { SEASONALITY_LABEL, STATUSES, STATUS_LABEL, type SourcedField, type Status } from "@/lib/constants";
import { dzd, num, pct, shortDate, usd } from "@/lib/format";
import { researchLinks } from "@/lib/research-links";
import { VERDICT_LABEL } from "@/lib/scoring";
import type { ProductDTO } from "@/lib/types";
import { AiPanel } from "./ai-panel";
import { SignalsEditor } from "./signals-editor";
import { useToast } from "./toast";
import { Notice, ScoreBadge, SourceBadge, StatusBadge, Thumb } from "./ui";

export function ProductDetail({ initial, ai }: { initial: ProductDTO; ai: { configured: boolean; model: string } }) {
  const router = useRouter();
  const toast = useToast();
  const [p, setP] = useState(initial);
  const [term, setTerm] = useState(initial.nameFr);
  const ev = p.evaluation;
  const sc = ev.score;
  const pr = ev.profit;
  const fs = p.fieldSources as Partial<Record<SourcedField, string>>;
  const src = (f: SourcedField, v: number | null) => (v == null ? null : fs[f] === "AI_ESTIMATE" ? "AI_ESTIMATE" : "MANUAL") as "AI_ESTIMATE" | "MANUAL" | null;

  async function changeStatus(status: Status) {
    let reason: string | null | undefined;
    if (status === "REJECTED") {
      reason = prompt("Why are you rejecting this product? (optional — helps you remember later)", p.rejectionReason ?? "");
      if (reason === null) return;
    }
    try {
      setP(await api<ProductDTO>("PATCH", `/api/products/${p.id}`, { status, ...(status === "REJECTED" ? { rejectionReason: reason } : {}) }));
      toast(`Status: ${STATUS_LABEL[status]}`);
    } catch (e) { toast(errMessage(e), "error"); }
  }

  async function remove() {
    if (!confirm(`Delete “${p.nameFr}” permanently? This also deletes its evidence and AI reports.`)) return;
    try { await api("DELETE", `/api/products/${p.id}`); toast("Product deleted"); router.push("/products"); router.refresh(); } catch (e) { toast(errMessage(e), "error"); }
  }

  const row = (label: string, value: string, source?: "AI_ESTIMATE" | "MANUAL" | null, strong?: boolean, tone?: string) => (
    <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className={`flex items-center gap-2 tabular-nums ${strong ? "font-extrabold" : "font-semibold"} ${tone ?? ""}`}>{value}{source && <SourceBadge source={source} />}</dd>
    </div>
  );

  return (
    <div className="space-y-6">
      <nav className="text-sm" aria-label="Breadcrumb"><Link href="/products" className="font-semibold text-teal-700 hover:underline">← Products</Link></nav>

      <section className="card card-pad flex flex-wrap items-start gap-4">
        <Thumb src={p.imageUrl} alt={p.nameFr} className="h-24 w-24" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold">{p.nameFr}</h1>
          {p.nameAr && <p dir="rtl" lang="ar" className="w-fit text-lg text-slate-600">{p.nameAr}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <StatusBadge status={p.status} />
            <span>{p.category?.name ?? "Uncategorised"}</span><span aria-hidden>·</span>
            <span>{SEASONALITY_LABEL[p.seasonality]}{p.seasonNote ? ` (${p.seasonNote})` : ""}</span>
            {p.solvesProblem === true && <><span aria-hidden>·</span><span className="font-semibold text-emerald-700">Solves a real problem</span></>}
            {p.solvesProblem === false && <><span aria-hidden>·</span><span>Impulse / nice-to-have</span></>}
          </div>
          {p.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{p.tags.map((t) => <span key={t} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">#{t}</span>)}</div>}
          {p.supplierUrl && <p className="mt-2 text-sm"><a href={p.supplierUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-teal-700 hover:underline">Supplier{p.supplierName ? `: ${p.supplierName}` : ""} ↗</a></p>}
          {p.status === "REJECTED" && p.rejectionReason && <p className="mt-2 text-sm text-red-700">Rejected: {p.rejectionReason}</p>}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-col sm:items-end">
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="status-quick">Status</label>
            <select id="status-quick" className="input !w-auto !py-1.5" value={p.status} onChange={(e) => changeStatus(e.target.value as Status)}>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
          </div>
          <div className="flex gap-2">
            <Link href={`/products/${p.id}/edit`} className="btn btn-secondary btn-sm">Edit</Link>
            <a href={`/api/products/${p.id}/pdf`} className="btn btn-secondary btn-sm">PDF report</a>
            <button onClick={remove} className="btn btn-danger btn-sm">Delete</button>
          </div>
        </div>
      </section>

      {!ev.rateConfirmed && <Notice kind="warn">Profit uses a placeholder rate of {ev.usdToDzd} DZD per USD. <Link href="/settings" className="font-semibold underline">Set your real rate</Link> for accurate margins.</Notice>}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card card-pad" aria-labelledby="score">
          <h2 id="score" className="h-section">Opportunity score</h2>
          <div className="mt-3 flex items-center gap-4">
            <ScoreBadge score={sc.total} coverage={sc.coverage} size="lg" />
            <div><p className="font-bold">{VERDICT_LABEL[sc.verdict]}</p><p className="text-xs text-slate-500">out of 100</p></div>
          </div>
          <div className="mt-4">
            <div className="flex justify-between text-xs"><span className="font-semibold text-slate-600">Data coverage</span><span className="tabular-nums">{sc.coverage}%</span></div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100" role="meter" aria-valuenow={sc.coverage} aria-valuemin={0} aria-valuemax={100} aria-label="Data coverage"><div className={`h-full ${sc.coverage >= 60 ? "bg-teal-600" : "bg-amber-500"}`} style={{ width: `${sc.coverage}%` }} /></div>
          </div>
          {sc.aiShare > 0 && <p className="mt-3 rounded bg-amber-50 px-2 py-1.5 text-xs text-amber-900 ring-1 ring-amber-200"><strong>{sc.aiShare}%</strong> of the scored inputs are AI estimates, not your own research.</p>}
          {sc.coverage < 60 && <p className="mt-3 text-xs text-slate-600">Less than 60% of the inputs are filled in, so this score is provisional. Missing data counts as 0 points.</p>}
        </section>

        <section className="card card-pad lg:col-span-2" aria-labelledby="breakdown">
          <h2 id="breakdown" className="h-section">Score breakdown</h2>
          <ul className="mt-3 space-y-3">
            {sc.components.map((c) => (
              <li key={c.key}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 font-semibold">{c.label} <SourceBadge source={c.source} /></span>
                  <span className="tabular-nums font-bold">{c.points === null ? "—" : c.points} <span className="font-normal text-slate-400">/ {c.max}</span></span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${c.source === "AI_ESTIMATE" ? "bg-amber-400" : "bg-teal-600"}`} style={{ width: `${c.points === null ? 0 : (c.points / c.max) * 100}%` }} /></div>
                <p className="mt-1 text-xs text-slate-500">{c.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card card-pad" aria-labelledby="econ">
          <div className="flex items-baseline justify-between"><h2 id="econ" className="h-section">Unit economics</h2><span className="text-xs text-slate-500">1 USD = {ev.usdToDzd} DZD</span></div>
          <dl className="mt-2 divide-y divide-slate-100">
            {row("China price", usd(p.chinaPriceUsd), src("chinaPriceUsd", p.chinaPriceUsd))}
            {row("Shipping", usd(p.shippingCostUsd), src("shippingCostUsd", p.shippingCostUsd))}
            {row("Customs", usd(p.customsCostUsd), src("customsCostUsd", p.customsCostUsd))}
            {row("Landed cost", dzd(pr.landedCostDzd), null, true)}
            {row("Algerian delivery", dzd(p.deliveryCostDzd), src("deliveryCostDzd", p.deliveryCostDzd))}
            {row("Ad cost per order", dzd(p.adCostPerOrderDzd), src("adCostPerOrderDzd", p.adCostPerOrderDzd))}
            {row("Selling price", dzd(p.sellingPriceDzd), src("sellingPriceDzd", p.sellingPriceDzd), true)}
            {row("Net profit / order", dzd(pr.netProfitDzd), null, true, pr.netProfitDzd != null && pr.netProfitDzd < 0 ? "text-red-600" : "text-emerald-700")}
            {row("Net margin", pct(pr.netMarginPct), null, true)}
            {row("Break-even ad cost", dzd(pr.breakEvenAdCostDzd))}
            {row("Break-even ROAS", pr.breakEvenRoas == null ? "—" : pr.breakEvenRoas.toFixed(2))}
          </dl>
          {pr.assumedZero.length > 0 && pr.netProfitDzd !== null && <div className="mt-3"><Notice kind="warn">Blank costs counted as 0: {pr.assumedZero.join(", ")}. Profit is optimistic until filled in.</Notice></div>}
          {pr.landedCostDzd === null && <p className="mt-3 text-sm text-slate-500">Add the China price and your selling price to see profit. <Link href={`/products/${p.id}/edit`} className="font-semibold text-teal-700 underline">Edit product</Link></p>}
        </section>

        <section className="card card-pad" aria-labelledby="specs">
          <h2 id="specs" className="h-section">Specs & research notes</h2>
          <dl className="mt-2 divide-y divide-slate-100">
            {row("Weight", p.weightGrams ? `${num(p.weightGrams)} g` : "—")}
            {row("Dimensions", p.lengthCm && p.widthCm && p.heightCm ? `${p.lengthCm} × ${p.widthCm} × ${p.heightCm} cm` : "—")}
            {row("Fragile", p.isFragile ? "Yes" : "No")}
            {row("Shipping restrictions", p.hasRestrictions ? "Yes" : "None noted")}
            {row("Added / updated", `${shortDate(p.createdAt)} / ${shortDate(p.updatedAt)}`)}
          </dl>
          {[["Problem it solves", p.problemSolved], ["Target audience", p.targetAudience], ["Notes", p.notes]].map(([k, v]) => v ? <div key={k} className="mt-3"><h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">{k}</h3><p className="mt-0.5 whitespace-pre-wrap text-sm">{v}</p></div> : null)}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2"><SignalsEditor product={p} onChange={setP} /></div>
        <section className="card card-pad h-fit" aria-labelledby="links">
          <h2 id="links" className="h-section">Research links</h2>
          <p className="mb-3 mt-1 text-xs text-slate-500">Open public sources pre-filtered for Algeria, then record what you find under “Market evidence”.</p>
          <label className="label" htmlFor="term">Search term</label>
          <input id="term" className="input mb-3" value={term} onChange={(e) => setTerm(e.target.value)} />
          <ul className="space-y-1">
            {researchLinks(term).map((l) => (
              <li key={l.label}><a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm hover:border-teal-600 hover:bg-teal-50"><span><span className="block font-semibold">{l.label}</span><span className="block text-xs text-slate-500">{l.purpose}</span></span><span aria-hidden className="text-slate-400">↗</span></a></li>
            ))}
          </ul>
        </section>
      </div>

      <AiPanel product={p} ai={ai} onChange={setP} />
    </div>
  );
}
