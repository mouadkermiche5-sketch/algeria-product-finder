"use client";
import { useState } from "react";
import { api, errMessage } from "@/lib/api-client";
import { SIGNAL_KINDS, SIGNAL_META, type SignalKindValue, type SourceValue } from "@/lib/constants";
import type { ProductDTO } from "@/lib/types";
import { useToast } from "./toast";
import { Notice, SourceBadge, Spinner } from "./ui";

interface Draft { rating: number | null; evidence: string; evidenceUrl: string; source: SourceValue; dirty: boolean }

function fromProduct(p: ProductDTO): Record<SignalKindValue, Draft> {
  const out = {} as Record<SignalKindValue, Draft>;
  for (const k of SIGNAL_KINDS) {
    const s = p.signals.find((x) => x.kind === k);
    out[k] = { rating: s?.rating ?? null, evidence: s?.evidence ?? "", evidenceUrl: s?.evidenceUrl ?? "", source: s?.source ?? "MANUAL", dirty: false };
  }
  return out;
}

export function SignalsEditor({ product, onChange }: { product: ProductDTO; onChange: (p: ProductDTO) => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState(() => fromProduct(product));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lastSeen, setLastSeen] = useState(product.signals);

  // When the product changes from outside (e.g. AI estimates applied), reload drafts that aren't being edited.
  if (product.signals !== lastSeen) {
    setLastSeen(product.signals);
    setDraft(fromProduct(product));
  }

  const dirtyKinds = SIGNAL_KINDS.filter((k) => draft[k].dirty);
  const edit = (k: SignalKindValue, patch: Partial<Draft>) => setDraft((d) => ({ ...d, [k]: { ...d[k], ...patch, source: "MANUAL", dirty: true } }));

  async function save() {
    setError("");
    const missing = dirtyKinds.filter((k) => draft[k].rating === null);
    if (missing.length) { setError(`Pick a 1–5 rating for: ${missing.map((k) => SIGNAL_META[k].label).join(", ")}.`); return; }
    setBusy(true);
    try {
      const p = await api<ProductDTO>("PUT", `/api/products/${product.id}/signals`, {
        signals: dirtyKinds.map((k) => ({ kind: k, rating: draft[k].rating, source: "MANUAL", evidence: draft[k].evidence, evidenceUrl: draft[k].evidenceUrl })),
      });
      onChange(p);
      toast("Market evidence saved");
    } catch (e) { setError(errMessage(e)); } finally { setBusy(false); }
  }

  async function clear(k: SignalKindValue) {
    if (!product.signals.some((s) => s.kind === k)) { setDraft((d) => ({ ...d, [k]: { rating: null, evidence: "", evidenceUrl: "", source: "MANUAL", dirty: false } })); return; }
    try { onChange(await api<ProductDTO>("DELETE", `/api/products/${product.id}/signals/${k}`)); toast("Rating cleared"); } catch (e) { toast(errMessage(e), "error"); }
  }

  return (
    <section className="card card-pad" aria-labelledby="sig">
      <h2 id="sig" className="h-section">Market evidence</h2>
      <p className="mb-4 mt-1 text-sm text-slate-500">Rate each factor from what you actually observed and note the evidence. The app does not collect market data for you — use the research links, then record what you find. Unrated factors score 0 and lower the data-coverage figure.</p>
      <div className="space-y-5">
        {SIGNAL_KINDS.map((k) => {
          const m = SIGNAL_META[k]; const d = draft[k];
          return (
            <fieldset key={k} className="rounded-lg border border-slate-200 p-3 sm:p-4">
              <legend className="flex items-center gap-2 px-1 text-sm font-bold">{m.label} {d.rating !== null && <SourceBadge source={d.source} />}</legend>
              <p className="text-xs text-slate-500">{m.help}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2" role="radiogroup" aria-label={`${m.label} rating`}>
                {[1, 2, 3, 4, 5].map((r) => (
                  <label key={r} className={`cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${d.rating === r ? "border-teal-700 bg-teal-700 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
                    <input type="radio" className="sr-only" name={`r-${k}`} checked={d.rating === r} onChange={() => edit(k, { rating: r })} />{r}
                  </label>
                ))}
                {d.rating !== null && <span className="text-sm font-medium text-slate-700">{m.scale[d.rating - 1]}</span>}
                {d.rating !== null && <button type="button" onClick={() => clear(k)} className="ml-auto text-xs font-semibold text-slate-500 hover:text-red-600">Clear</button>}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-5">
                <div className="sm:col-span-3"><label className="label" htmlFor={`ev-${k}`}>Evidence</label><textarea id={`ev-${k}`} rows={2} className="input" placeholder={m.evidenceHint} value={d.evidence} onChange={(e) => edit(k, { evidence: e.target.value })} /></div>
                <div className="sm:col-span-2"><label className="label" htmlFor={`url-${k}`}>Source link</label><input id={`url-${k}`} type="url" className="input" placeholder="https://…" value={d.evidenceUrl} onChange={(e) => edit(k, { evidenceUrl: e.target.value })} /></div>
              </div>
              {d.source === "AI_ESTIMATE" && !d.dirty && d.rating !== null && <p className="mt-2 text-xs text-amber-800">This rating is an AI guess. Edit it after you've checked real data and it becomes yours.</p>}
            </fieldset>
          );
        })}
      </div>
      {error && <div className="mt-4"><Notice kind="error">{error}</Notice></div>}
      <div className="mt-4 flex items-center justify-end gap-3">
        {dirtyKinds.length > 0 && <span className="text-xs text-slate-500">{dirtyKinds.length} unsaved change{dirtyKinds.length > 1 ? "s" : ""}</span>}
        <button className="btn btn-primary" onClick={save} disabled={busy || dirtyKinds.length === 0}>{busy && <Spinner />}Save evidence</button>
      </div>
    </section>
  );
}
