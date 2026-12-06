"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { api, ApiClientError, errMessage } from "@/lib/api-client";
import { SEASONALITIES, SEASONALITY_LABEL, SOURCED_FIELDS, STATUSES, STATUS_LABEL, type SourcedField } from "@/lib/constants";
import { dzd, num, pct } from "@/lib/format";
import { computeProfit } from "@/lib/profit";
import { chargeableWeightKg } from "@/lib/scoring";
import type { CategoryDTO, ProductDTO, SettingsDTO } from "@/lib/types";
import { useToast } from "./toast";
import { FieldError, Notice, SourceBadge, Spinner, Thumb } from "./ui";

type Str = string;
interface FormState {
  nameFr: Str; nameAr: Str; categoryId: Str; imageUrl: Str; supplierName: Str; supplierUrl: Str; tags: Str;
  chinaPriceUsd: Str; shippingCostUsd: Str; customsCostUsd: Str; deliveryCostDzd: Str; adCostPerOrderDzd: Str; sellingPriceDzd: Str;
  weightGrams: Str; lengthCm: Str; widthCm: Str; heightCm: Str; isFragile: boolean; hasRestrictions: boolean;
  targetAudience: Str; problemSolved: Str; solvesProblem: "" | "true" | "false"; seasonality: string; seasonNote: Str; notes: Str;
  status: string; rejectionReason: Str;
}

const s = (v: number | string | null | undefined) => (v === null || v === undefined ? "" : String(v));
const n = (v: string) => (v.trim() === "" ? null : Number(v));

function initialState(p: ProductDTO | undefined, settings: SettingsDTO): FormState {
  return {
    nameFr: p?.nameFr ?? "", nameAr: p?.nameAr ?? "", categoryId: p?.categoryId ?? "", imageUrl: p?.imageUrl ?? "", supplierName: p?.supplierName ?? "", supplierUrl: p?.supplierUrl ?? "", tags: p?.tags.join(", ") ?? "",
    chinaPriceUsd: s(p?.chinaPriceUsd), shippingCostUsd: s(p?.shippingCostUsd), customsCostUsd: s(p?.customsCostUsd),
    deliveryCostDzd: p ? s(p.deliveryCostDzd) : s(settings.defaultDeliveryDzd),
    adCostPerOrderDzd: p ? s(p.adCostPerOrderDzd) : s(settings.defaultAdCostDzd),
    sellingPriceDzd: s(p?.sellingPriceDzd),
    weightGrams: s(p?.weightGrams), lengthCm: s(p?.lengthCm), widthCm: s(p?.widthCm), heightCm: s(p?.heightCm),
    isFragile: p?.isFragile ?? false, hasRestrictions: p?.hasRestrictions ?? false,
    targetAudience: p?.targetAudience ?? "", problemSolved: p?.problemSolved ?? "",
    solvesProblem: p?.solvesProblem == null ? "" : p.solvesProblem ? "true" : "false",
    seasonality: p?.seasonality ?? "UNKNOWN", seasonNote: p?.seasonNote ?? "", notes: p?.notes ?? "",
    status: p?.status ?? "IDEA", rejectionReason: p?.rejectionReason ?? "",
  };
}

export function ProductForm({ product, categories, settings }: { product?: ProductDTO; categories: CategoryDTO[]; settings: SettingsDTO }) {
  const router = useRouter();
  const toast = useToast();
  const edit = !!product;
  const [f, setF] = useState<FormState>(() => initialState(product, settings));
  const [aiFields, setAiFields] = useState<Partial<Record<SourcedField, "AI_ESTIMATE">>>(() => (product?.fieldSources ?? {}) as Partial<Record<SourcedField, "AI_ESTIMATE">>);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((o) => ({ ...o, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: "" } : e));
    // Editing a value yourself turns an AI estimate back into your own data.
    if ((SOURCED_FIELDS as readonly string[]).includes(k)) setAiFields((a) => { const c = { ...a }; delete c[k as SourcedField]; return c; });
  };

  const profit = useMemo(() => computeProfit({
    usdToDzd: settings.usdToDzd, chinaPriceUsd: n(f.chinaPriceUsd), shippingCostUsd: n(f.shippingCostUsd), customsCostUsd: n(f.customsCostUsd),
    deliveryCostDzd: n(f.deliveryCostDzd), adCostPerOrderDzd: n(f.adCostPerOrderDzd), sellingPriceDzd: n(f.sellingPriceDzd),
  }), [f, settings.usdToDzd]);
  const wt = useMemo(() => chargeableWeightKg({ weightGrams: n(f.weightGrams), lengthCm: n(f.lengthCm), widthCm: n(f.widthCm), heightCm: n(f.heightCm) }), [f.weightGrams, f.lengthCm, f.widthCm, f.heightCm]);

  async function upload(file: File) {
    setUploading(true);
    try {
      const fd = new FormData(); fd.set("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: fd });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Upload failed");
      set("imageUrl", d.url);
    } catch (e) { toast(errMessage(e), "error"); } finally { setUploading(false); }
  }

  function validate() {
    const e: Record<string, string> = {};
    if (!f.nameFr.trim()) e.nameFr = "French name is required";
    for (const k of ["chinaPriceUsd", "shippingCostUsd", "customsCostUsd", "deliveryCostDzd", "adCostPerOrderDzd", "sellingPriceDzd", "weightGrams", "lengthCm", "widthCm", "heightCm"] as const) {
      const v = n(f[k]);
      if (v !== null && (!Number.isFinite(v) || v < 0)) e[k] = "Enter a number ≥ 0";
    }
    if (n(f.weightGrams) === 0) e.weightGrams = "Must be at least 1 g";
    return e;
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setFormError("");
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) { setFormError("Please fix the highlighted fields."); document.getElementById(Object.keys(e)[0])?.focus(); return; }
    const w = n(f.weightGrams);
    const body = {
      nameFr: f.nameFr, nameAr: f.nameAr, categoryId: f.categoryId || null, imageUrl: f.imageUrl, supplierName: f.supplierName, supplierUrl: f.supplierUrl,
      tags: f.tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
      chinaPriceUsd: n(f.chinaPriceUsd), shippingCostUsd: n(f.shippingCostUsd), customsCostUsd: n(f.customsCostUsd),
      deliveryCostDzd: n(f.deliveryCostDzd), adCostPerOrderDzd: n(f.adCostPerOrderDzd), sellingPriceDzd: n(f.sellingPriceDzd),
      fieldSources: aiFields,
      weightGrams: w === null ? null : Math.round(w), lengthCm: n(f.lengthCm), widthCm: n(f.widthCm), heightCm: n(f.heightCm),
      isFragile: f.isFragile, hasRestrictions: f.hasRestrictions,
      targetAudience: f.targetAudience, problemSolved: f.problemSolved, solvesProblem: f.solvesProblem === "" ? null : f.solvesProblem === "true",
      seasonality: f.seasonality, seasonNote: f.seasonNote, notes: f.notes, status: f.status, rejectionReason: f.status === "REJECTED" ? f.rejectionReason : null,
    };
    setBusy(true);
    try {
      const saved = edit ? await api<ProductDTO>("PATCH", `/api/products/${product!.id}`, body) : await api<ProductDTO>("POST", "/api/products", body);
      toast(edit ? "Product updated" : "Product created");
      router.push(`/products/${saved.id}`);
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) setErrors(err.fields);
      setFormError(errMessage(err));
      setBusy(false);
    }
  }

  const text = (id: keyof FormState, label: string, o: { ph?: string; rtl?: boolean; hint?: string; type?: string; required?: boolean } = {}) => (
    <div>
      <label className="label" htmlFor={id}>{label}{o.required && <span className="text-red-600"> *</span>}</label>
      <input id={id} type={o.type ?? "text"} dir={o.rtl ? "rtl" : undefined} className={`input ${errors[id] ? "input-error" : ""}`} placeholder={o.ph} value={f[id] as string} onChange={(e) => set(id, e.target.value as never)} aria-invalid={!!errors[id]} />
      {o.hint && <p className="mt-1 text-xs text-slate-500">{o.hint}</p>}
      <FieldError msg={errors[id]} />
    </div>
  );
  const numField = (id: keyof FormState, label: string, unit: string, o: { step?: string; hint?: string } = {}) => (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2"><label className="label !mb-0" htmlFor={id}>{label}</label>{(SOURCED_FIELDS as readonly string[]).includes(id) && f[id] !== "" && <SourceBadge source={aiFields[id as SourcedField] ? "AI_ESTIMATE" : "MANUAL"} />}</div>
      <div className="relative">
        <input id={id} inputMode="decimal" type="number" min={0} step={o.step ?? "any"} className={`input pr-14 ${errors[id] ? "input-error" : ""} ${aiFields[id as SourcedField] ? "bg-amber-50" : ""}`} value={f[id] as string} onChange={(e) => set(id, e.target.value as never)} aria-invalid={!!errors[id]} />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-semibold text-slate-400">{unit}</span>
      </div>
      {o.hint && <p className="mt-1 text-xs text-slate-500">{o.hint}</p>}
      <FieldError msg={errors[id]} />
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">{edit ? "Edit product" : "Add product"}</h1>
          <p className="text-sm text-slate-500">Enter what you actually found. Leave unknowns blank — the score will say how much data it rests on.</p>
        </div>
        <div className="flex gap-2">
          <Link href={edit ? `/products/${product!.id}` : "/products"} className="btn btn-secondary">Cancel</Link>
          <button className="btn btn-primary" disabled={busy || uploading}>{busy && <Spinner />}{edit ? "Save changes" : "Create product"}</button>
        </div>
      </div>
      {formError && <Notice kind="error">{formError}</Notice>}

      <section className="card card-pad space-y-4" aria-labelledby="s-basic">
        <h2 id="s-basic" className="h-section">Basics</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {text("nameFr", "Name (French)", { required: true, ph: "ex. Mini projecteur LED portable" })}
          {text("nameAr", "Name (Arabic)", { rtl: true, ph: "الاسم بالعربية" })}
          <div>
            <label className="label" htmlFor="categoryId">Category</label>
            <select id="categoryId" className="input" value={f.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
              <option value="">Uncategorised</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.nameAr ? ` — ${c.nameAr}` : ""}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-500">Manage categories in <Link href="/settings" className="underline">Settings</Link>.</p>
          </div>
          {text("tags", "Tags", { ph: "gadget, led, ramadan", hint: "Comma-separated" })}
          {text("supplierName", "Supplier name", { ph: "ex. Shenzhen Light Co." })}
          {text("supplierUrl", "Supplier link", { type: "url", ph: "https://www.aliexpress.com/item/…" })}
        </div>
        <div className="flex flex-wrap items-start gap-4">
          <Thumb src={f.imageUrl || null} alt="Product preview" className="h-24 w-24" />
          <div className="min-w-[16rem] flex-1 space-y-2">
            {text("imageUrl", "Image URL", { ph: "https://… (or upload below)" })}
            <label className="btn btn-secondary btn-sm cursor-pointer">
              {uploading ? <Spinner /> : null} Upload image (JPG/PNG/WebP, ≤ 3 MB)
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ""; }} />
            </label>
          </div>
        </div>
      </section>

      <section className="card card-pad space-y-4" aria-labelledby="s-cost">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="s-cost" className="h-section">Costs & pricing</h2>
          <p className="text-xs text-slate-500">Rate: 1 USD = {settings.usdToDzd} DZD{!settings.rateConfirmed && <span className="font-semibold text-amber-700"> (unconfirmed default — <Link href="/settings" className="underline">set yours</Link>)</span>}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {numField("chinaPriceUsd", "China price", "USD", { hint: "Per unit, from the supplier" })}
          {numField("shippingCostUsd", "Shipping to Algeria", "USD", { hint: "Per unit — from a quote if you have one" })}
          {numField("customsCostUsd", "Customs & duties", "USD", { hint: "Per unit" })}
          {numField("deliveryCostDzd", "Algerian delivery", "DZD", { hint: "Last-mile / COD delivery per order" })}
          {numField("adCostPerOrderDzd", "Ad cost per order", "DZD", { hint: "Your target/measured cost per order" })}
          {numField("sellingPriceDzd", "Selling price", "DZD", { hint: "What the customer pays" })}
        </div>
        <div className="grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-4" aria-live="polite">
          <Metric label="Landed cost" value={dzd(profit.landedCostDzd)} />
          <Metric label="Net profit / order" value={dzd(profit.netProfitDzd)} tone={profit.netProfitDzd != null && profit.netProfitDzd < 0 ? "text-red-600" : "text-emerald-700"} />
          <Metric label="Net margin" value={pct(profit.netMarginPct)} />
          <Metric label="Break-even ad cost" value={dzd(profit.breakEvenAdCostDzd)} />
        </div>
        {profit.assumedZero.length > 0 && profit.netProfitDzd !== null && <Notice kind="warn">Blank costs are counted as 0 ({profit.assumedZero.join(", ")}), so this profit is optimistic until you fill them in.</Notice>}
      </section>

      <section className="card card-pad space-y-4" aria-labelledby="s-phys">
        <h2 id="s-phys" className="h-section">Weight & dimensions</h2>
        <div className="grid gap-4 sm:grid-cols-4">
          {numField("weightGrams", "Weight", "g", { step: "1" })}
          {numField("lengthCm", "Length", "cm")}
          {numField("widthCm", "Width", "cm")}
          {numField("heightCm", "Height", "cm")}
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.isFragile} onChange={(e) => set("isFragile", e.target.checked)} /> Fragile</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={f.hasRestrictions} onChange={(e) => set("hasRestrictions", e.target.checked)} /> Shipping/customs restrictions (batteries, liquids, magnets, needs approval…)</label>
        </div>
        {wt && <p className="text-xs text-slate-500">Chargeable weight: <strong>{num(wt.chargeable, 2)} kg</strong> (actual {num(wt.actual, 2)} kg{wt.volumetric !== null ? `, volumetric ${num(wt.volumetric, 2)} kg` : ", add dimensions for volumetric weight"}).</p>}
      </section>

      <section className="card card-pad space-y-4" aria-labelledby="s-res">
        <h2 id="s-res" className="h-section">Research</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="problemSolved">Problem it solves</label><textarea id="problemSolved" rows={3} className="input" value={f.problemSolved} onChange={(e) => set("problemSolved", e.target.value)} placeholder="What real, everyday problem does it fix?" /></div>
          <div><label className="label" htmlFor="targetAudience">Target audience</label><textarea id="targetAudience" rows={3} className="input" value={f.targetAudience} onChange={(e) => set("targetAudience", e.target.value)} placeholder="Who buys it and why?" /></div>
          <div>
            <label className="label" htmlFor="solvesProblem">Solves a real problem?</label>
            <select id="solvesProblem" className="input" value={f.solvesProblem} onChange={(e) => set("solvesProblem", e.target.value as FormState["solvesProblem"])}><option value="">Not sure yet</option><option value="true">Yes</option><option value="false">No — impulse / nice-to-have</option></select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="seasonality">Demand pattern</label>
              <select id="seasonality" className="input" value={f.seasonality} onChange={(e) => set("seasonality", e.target.value)}>{SEASONALITIES.map((x) => <option key={x} value={x}>{SEASONALITY_LABEL[x]}</option>)}</select>
            </div>
            {f.seasonality === "SEASONAL" && text("seasonNote", "Season", { ph: "Ramadan, summer…" })}
          </div>
          <div>
            <label className="label" htmlFor="status">Status</label>
            <select id="status" className="input" value={f.status} onChange={(e) => set("status", e.target.value)}>{STATUSES.map((x) => <option key={x} value={x}>{STATUS_LABEL[x]}</option>)}</select>
          </div>
          {f.status === "REJECTED" && text("rejectionReason", "Why rejected?", { ph: "Saturated, low margin, restricted…" })}
        </div>
        <div><label className="label" htmlFor="notes">Notes</label><textarea id="notes" rows={4} className="input" value={f.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Anything else worth remembering" /></div>
        {!edit && <Notice kind="info">After saving you can record <strong>market evidence</strong> (demand, competition, ad potential, uniqueness) and request an optional AI analysis.</Notice>}
      </section>

      <div className="flex justify-end gap-2 pb-4">
        <Link href={edit ? `/products/${product!.id}` : "/products"} className="btn btn-secondary">Cancel</Link>
        <button className="btn btn-primary" disabled={busy || uploading}>{busy && <Spinner />}{edit ? "Save changes" : "Create product"}</button>
      </div>
    </form>
  );
}

function Metric({ label, value, tone = "text-slate-900" }: { label: string; value: string; tone?: string }) {
  return <div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p><p className={`text-lg font-extrabold tabular-nums ${tone}`}>{value}</p></div>;
}
