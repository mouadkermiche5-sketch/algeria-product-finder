"use client";
import { useState } from "react";
import { api, errMessage } from "@/lib/api-client";
import { dzd, num, pct, shortDate } from "@/lib/format";
import { computeProfit } from "@/lib/profit";
import type { ProductDTO } from "@/lib/types";
import type { AiReportContent } from "@/server/ai/schema";
import { useToast } from "./toast";
import { Notice, Spinner } from "./ui";

type Report = ProductDTO["aiReports"][number];
const content = (r: Report) => r.content as unknown as AiReportContent;

function List({ title, items, tone }: { title: string; items: string[]; tone?: string }) {
  return (
    <div>
      <h4 className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">{title}</h4>
      <ul className={`list-disc space-y-1 pl-5 text-sm ${tone ?? ""}`}>{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  );
}

export function AiPanel({ product, ai, onChange }: { product: ProductDTO; ai: { configured: boolean; model: string }; onChange: (p: ProductDTO) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [opt, setOpt] = useState({ signals: true, price: true, costs: false, overwriteManual: false });
  const [applying, setApplying] = useState(false);

  const reports = product.aiReports;
  const report = reports.find((r) => r.id === selected) ?? reports[0];
  const c = report ? content(report) : null;
  const ev = product.evaluation;

  async function generate() {
    setBusy(true); setError("");
    try {
      const { report: r } = await api<{ report: Report }>("POST", `/api/products/${product.id}/reports`);
      onChange({ ...product, aiReports: [r, ...product.aiReports] });
      setSelected(r.id);
      toast("AI analysis generated");
    } catch (e) { setError(errMessage(e)); } finally { setBusy(false); }
  }

  async function remove() {
    if (!report || !confirm("Delete this AI report?")) return;
    try { await api("DELETE", `/api/products/${product.id}/reports/${report.id}`); onChange({ ...product, aiReports: reports.filter((r) => r.id !== report.id) }); setSelected(null); } catch (e) { toast(errMessage(e), "error"); }
  }

  async function apply() {
    if (!report) return;
    setApplying(true);
    try {
      const r = await api<{ applied: string[]; skipped: string[]; product: ProductDTO }>("POST", `/api/products/${product.id}/reports/${report.id}/apply`, opt);
      onChange(r.product);
      toast(`Applied ${r.applied.length} estimate${r.applied.length === 1 ? "" : "s"} (tagged “AI estimate”).${r.skipped.length ? ` Kept ${r.skipped.length} value${r.skipped.length === 1 ? "" : "s"} you entered.` : ""}`);
    } catch (e) { toast(errMessage(e), "error"); } finally { setApplying(false); }
  }

  const atRec = c ? computeProfit({ usdToDzd: ev.usdToDzd, chinaPriceUsd: product.chinaPriceUsd, shippingCostUsd: product.shippingCostUsd, customsCostUsd: product.customsCostUsd, deliveryCostDzd: product.deliveryCostDzd, adCostPerOrderDzd: product.adCostPerOrderDzd, sellingPriceDzd: c.pricing.recommendedDzd }) : null;

  return (
    <section className="card card-pad" aria-labelledby="ai">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="ai" className="h-section">AI analysis <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800 ring-1 ring-inset ring-amber-300">Estimate</span></h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">Advantages, objections, pricing, marketing and a test plan, written by an AI model from general knowledge. It has no live market data and cannot know real sales, search volume or competitor counts.</p>
        </div>
        <button className="btn btn-primary" onClick={generate} disabled={busy || !ai.configured}>{busy ? <><Spinner /> Analysing… (up to a minute)</> : reports.length ? "Regenerate analysis" : "Generate AI analysis"}</button>
      </div>

      {!ai.configured && <div className="mt-4"><Notice kind="info">AI is not configured. Set <code className="rounded bg-sky-100 px-1">ANTHROPIC_API_KEY</code> in the server environment and restart. You can still do everything else manually.</Notice></div>}
      {error && <div className="mt-4"><Notice kind="error">{error}</Notice></div>}

      {report && c && (
        <div className="mt-5 space-y-5">
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <span className="min-w-0 flex-1"><strong>AI estimate, not market data.</strong> Generated {shortDate(report.createdAt)} · {report.model}. Verify the “Data gaps” below before spending money.</span>
            {reports.length > 1 && (
              <select aria-label="Report version" className="input !w-auto !py-1 text-xs" value={report.id} onChange={(e) => setSelected(e.target.value)}>
                {reports.map((r, i) => <option key={r.id} value={r.id}>{i === 0 ? "Latest · " : ""}{shortDate(r.createdAt)}</option>)}
              </select>
            )}
            <button onClick={remove} className="text-xs font-semibold underline">Delete</button>
          </div>

          <p className="text-sm leading-relaxed">{c.summary}</p>

          <div className="grid gap-5 md:grid-cols-2">
            <List title="Advantages" items={c.advantages} />
            <List title="Disadvantages" items={c.disadvantages} />
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <h4 className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Target audience</h4>
              <p className="text-sm">{c.targetAudience.summary}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{c.targetAudience.segments.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
            <div>
              <h4 className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Likely objections</h4>
              <ul className="space-y-2 text-sm">{c.objections.map((o, i) => <li key={i}><span className="font-semibold">{o.objection}</span><br /><span className="text-slate-600">→ {o.response}</span></li>)}</ul>
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 p-4">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Suggested selling price (AI estimate)</h4>
            <p className="text-2xl font-extrabold tabular-nums">{dzd(c.pricing.recommendedDzd)} <span className="text-sm font-medium text-slate-500">range {num(c.pricing.minDzd)}–{num(c.pricing.maxDzd)}</span></p>
            <p className="mt-1 text-sm text-slate-600">{c.pricing.rationale}</p>
            {atRec && (
              <p className="mt-3 text-sm">
                {atRec.netProfitDzd === null
                  ? <span className="text-slate-600">Add a China price to see the estimated profit at this price.</span>
                  : <>Estimated profit at this price: <strong className={atRec.netProfitDzd < 0 ? "text-red-600" : "text-emerald-700"}>{dzd(atRec.netProfitDzd)} / order ({pct(atRec.netMarginPct)})</strong> <span className="text-slate-500">— calculated by the app from your costs, not by the AI.</span>{atRec.assumedZero.length > 0 && <span className="text-amber-700"> Blank costs counted as 0: {atRec.assumedZero.join(", ")}.</span>}</>}
              </p>
            )}
            {c.costEstimates && (
              <p className="mt-2 text-xs text-slate-600">Cost guesses: shipping {c.costEstimates.shippingCostUsd ?? "—"} USD · customs {c.costEstimates.customsCostUsd ?? "—"} USD · delivery {num(c.costEstimates.deliveryCostDzd)} DZD · ad cost/order {num(c.costEstimates.adCostPerOrderDzd)} DZD. {c.costEstimates.rationale}</p>
            )}
          </div>

          <div>
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Marketing strategy</h4>
            <div className="grid gap-5 md:grid-cols-2">
              <List title="Angles" items={c.marketing.angles} />
              <List title="Creative ideas" items={c.marketing.creativeIdeas} />
              <List title="Offer ideas" items={c.marketing.offerIdeas} />
              <List title="Placements" items={c.marketing.placements} />
            </div>
            <h4 className="mb-1 mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">Ad hooks</h4>
            <ul className="space-y-1.5 text-sm">{c.marketing.hooks.map((h, i) => <li key={i} className="flex flex-wrap justify-between gap-x-4 rounded border border-slate-200 px-3 py-2"><span>{h.fr}</span><span dir="rtl" lang="ar" className="font-medium">{h.ar}</span></li>)}</ul>
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Product test recommendation</h4>
            <p className="text-sm font-semibold">≈ {dzd(c.testing.suggestedBudgetDzd)} over {c.testing.durationDays} day{c.testing.durationDays === 1 ? "" : "s"} · {c.testing.creativesToTest} creative{c.testing.creativesToTest === 1 ? "" : "s"}</p>
            <div className="mt-3 grid gap-5 md:grid-cols-2"><List title="Scale if" items={c.testing.successCriteria} /><List title="Stop if" items={c.testing.stopCriteria} /></div>
            {c.testing.notes && <p className="mt-3 text-sm text-slate-600">{c.testing.notes}</p>}
          </div>

          <div className="rounded-lg border border-amber-300 bg-amber-50/60 p-4"><List title="Data gaps — verify with real data before spending" items={c.dataGaps} /></div>

          <div className="rounded-lg border border-slate-200 p-4">
            <h4 className="text-sm font-bold">Use these estimates on the product</h4>
            <p className="mb-3 text-xs text-slate-500">Applied values are tagged “AI estimate” everywhere (list, score, exports). By default nothing you entered yourself is overwritten.</p>
            <div className="space-y-2 text-sm">
              <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={opt.signals} onChange={(e) => setOpt({ ...opt, signals: e.target.checked })} /> Market ratings — demand {c.signalEstimates.demand.rating}/5, competition {c.signalEstimates.competition.rating}/5, ads {c.signalEstimates.advertising.rating}/5, uniqueness {c.signalEstimates.uniqueness.rating}/5</label>
              <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={opt.price} onChange={(e) => setOpt({ ...opt, price: e.target.checked })} /> Selling price → {dzd(c.pricing.recommendedDzd)}</label>
              {c.costEstimates && <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={opt.costs} onChange={(e) => setOpt({ ...opt, costs: e.target.checked })} /> Cost guesses (shipping, customs, delivery, ad cost) — fills blanks only</label>}
              <label className="flex items-start gap-2 text-amber-800"><input type="checkbox" className="mt-1" checked={opt.overwriteManual} onChange={(e) => setOpt({ ...opt, overwriteManual: e.target.checked })} /> Also replace values I entered myself (not recommended)</label>
            </div>
            <button className="btn btn-secondary mt-3" onClick={apply} disabled={applying || (!opt.signals && !opt.price && !opt.costs)}>{applying && <Spinner />}Apply selected estimates</button>
          </div>
        </div>
      )}
      {!report && !busy && ai.configured && <p className="mt-4 text-sm text-slate-500">No analysis yet. Generate one for a second opinion; it takes about 10–40 seconds.</p>}
    </section>
  );
}
