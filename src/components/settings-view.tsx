"use client";
import { useState } from "react";
import { api, ApiClientError, errMessage } from "@/lib/api-client";
import type { CategoryDTO, SettingsDTO } from "@/lib/types";
import { useToast } from "./toast";
import { FieldError, Notice, Spinner } from "./ui";

export function SettingsView({ settings: initial, categories: initialCats, ai }: { settings: SettingsDTO; categories: CategoryDTO[]; ai: { configured: boolean; model: string } }) {
  const toast = useToast();
  const [settings, setSettings] = useState(initial);
  const [rate, setRate] = useState(String(initial.usdToDzd));
  const [delivery, setDelivery] = useState(initial.defaultDeliveryDzd?.toString() ?? "");
  const [adCost, setAdCost] = useState(initial.defaultAdCostDzd?.toString() ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const [cats, setCats] = useState(initialCats);
  const [newName, setNewName] = useState("");
  const [newNameAr, setNewNameAr] = useState("");
  const [catError, setCatError] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string; nameAr: string } | null>(null);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setErrors({}); setBusy(true);
    const opt = (v: string) => (v.trim() === "" ? null : Number(v));
    try {
      const s = await api<SettingsDTO>("PUT", "/api/settings", { usdToDzd: Number(rate), defaultDeliveryDzd: opt(delivery), defaultAdCostDzd: opt(adCost) });
      setSettings(s);
      toast("Settings saved — all product scores were recalculated");
    } catch (err) {
      if (err instanceof ApiClientError && err.fields) setErrors(err.fields);
      toast(errMessage(err), "error");
    } finally { setBusy(false); }
  }

  const reload = async () => setCats((await api<{ categories: CategoryDTO[] }>("GET", "/api/categories")).categories);

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    setCatError("");
    try { await api("POST", "/api/categories", { name: newName, nameAr: newNameAr }); setNewName(""); setNewNameAr(""); await reload(); toast("Category added"); } catch (err) { setCatError(errMessage(err)); }
  }
  async function saveEdit() {
    if (!editing) return;
    setCatError("");
    try { await api("PUT", `/api/categories/${editing.id}`, { name: editing.name, nameAr: editing.nameAr }); setEditing(null); await reload(); toast("Category updated"); } catch (err) { setCatError(errMessage(err)); }
  }
  async function remove(c: CategoryDTO) {
    if (!confirm(`Delete “${c.name}”? ${c.productCount ? `Its ${c.productCount} product(s) will become uncategorised.` : ""}`)) return;
    try { await api("DELETE", `/api/categories/${c.id}`); await reload(); toast("Category deleted"); } catch (err) { setCatError(errMessage(err)); }
  }

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-extrabold">Settings</h1><p className="text-sm text-slate-500">Exchange rate, cost defaults and categories.</p></div>

      <form onSubmit={saveSettings} className="card card-pad space-y-4" noValidate>
        <h2 className="h-section">Money</h2>
        {!settings.rateConfirmed && <Notice kind="warn"><strong>This rate is a placeholder.</strong> Enter the USD → DZD rate you actually pay (official and parallel-market rates differ a lot). Every margin and score depends on it.</Notice>}
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="rate">1 USD in DZD</label>
            <input id="rate" type="number" min="0" step="any" className={`input ${errors.usdToDzd ? "input-error" : ""}`} value={rate} onChange={(e) => setRate(e.target.value)} required />
            <FieldError msg={errors.usdToDzd} />
          </div>
          <div>
            <label className="label" htmlFor="del">Default delivery cost (DZD)</label>
            <input id="del" type="number" min="0" step="any" className="input" value={delivery} onChange={(e) => setDelivery(e.target.value)} placeholder="Optional" />
            <p className="mt-1 text-xs text-slate-500">Prefilled on new products.</p>
            <FieldError msg={errors.defaultDeliveryDzd} />
          </div>
          <div>
            <label className="label" htmlFor="ads">Default ad cost per order (DZD)</label>
            <input id="ads" type="number" min="0" step="any" className="input" value={adCost} onChange={(e) => setAdCost(e.target.value)} placeholder="Optional" />
            <p className="mt-1 text-xs text-slate-500">Prefilled on new products.</p>
            <FieldError msg={errors.defaultAdCostDzd} />
          </div>
        </div>
        <div className="flex justify-end"><button className="btn btn-primary" disabled={busy}>{busy && <Spinner />}Save settings</button></div>
      </form>

      <section className="card card-pad" aria-labelledby="cats">
        <h2 id="cats" className="h-section">Categories</h2>
        {catError && <div className="mt-3"><Notice kind="error">{catError}</Notice></div>}
        <ul className="mt-3 divide-y divide-slate-100">
          {cats.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              {editing?.id === c.id ? (
                <>
                  <input aria-label="Category name" className="input !w-48" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                  <input aria-label="Arabic name" dir="rtl" className="input !w-48" value={editing.nameAr} onChange={(e) => setEditing({ ...editing, nameAr: e.target.value })} />
                  <button className="btn btn-primary btn-sm" onClick={saveEdit}>Save</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => setEditing(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <span className="min-w-0 flex-1"><span className="font-semibold">{c.name}</span>{c.nameAr && <span dir="rtl" className="ml-3 text-slate-500">{c.nameAr}</span>}</span>
                  <span className="text-xs text-slate-500">{c.productCount ?? 0} product{c.productCount === 1 ? "" : "s"}</span>
                  <button className="btn btn-secondary btn-sm" onClick={() => setEditing({ id: c.id, name: c.name, nameAr: c.nameAr ?? "" })}>Rename</button>
                  <button className="btn btn-danger btn-sm" onClick={() => remove(c)}>Delete</button>
                </>
              )}
            </li>
          ))}
        </ul>
        <form onSubmit={addCategory} className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-4">
          <div><label className="label" htmlFor="cn">New category</label><input id="cn" className="input !w-56" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name" required /></div>
          <div><label className="label" htmlFor="cna">Arabic name</label><input id="cna" dir="rtl" className="input !w-56" value={newNameAr} onChange={(e) => setNewNameAr(e.target.value)} placeholder="الاسم" /></div>
          <button className="btn btn-secondary">Add category</button>
        </form>
      </section>

      <section className="card card-pad" aria-labelledby="aiset">
        <h2 id="aiset" className="h-section">AI provider</h2>
        <p className="mt-2 text-sm">{ai.configured ? <>AI analysis is <strong className="text-emerald-700">enabled</strong> (model <code className="rounded bg-slate-100 px-1">{ai.model}</code>).</> : <>AI analysis is <strong className="text-amber-700">not configured</strong>.</>}</p>
        <p className="mt-1 text-xs text-slate-500">The API key is read from the server environment (<code>ANTHROPIC_API_KEY</code>) and is never sent to the browser. Change the model with <code>AI_MODEL</code>. Only product research fields are sent to the provider — never your account details.</p>
      </section>
    </div>
  );
}
