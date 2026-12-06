import Link from "next/link";
import { requirePageUser } from "@/server/auth";
import { getDashboard } from "@/server/services/dashboard";
import { getSettings } from "@/server/services/settings";
import { aiConfigured } from "@/server/ai/client";
import { STATUSES, STATUS_LABEL } from "@/lib/constants";
import { Notice, ScoreBadge, StatusBadge, Thumb } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard" };

const BAR: Record<string, string> = { IDEA: "bg-slate-400", RESEARCHING: "bg-sky-500", AWAITING_TEST: "bg-amber-500", TESTING: "bg-violet-500", APPROVED: "bg-emerald-600", REJECTED: "bg-red-500" };

function Stat({ label, value, href, tone = "text-slate-900", hint }: { label: string; value: number; href: string; tone?: string; hint?: string }) {
  return (
    <Link href={href} className="card card-pad block transition hover:border-teal-500 hover:shadow">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-extrabold tabular-nums ${tone}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </Link>
  );
}

function Bars({ rows }: { rows: { label: string; value: number; color: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[7.5rem_1fr_2rem] items-center gap-3 text-sm">
          <span className="truncate text-slate-600">{r.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-slate-100"><span className={`block h-full rounded-full ${r.color}`} style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="text-right font-semibold tabular-nums">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function Dashboard() {
  const user = await requirePageUser();
  const [d, settings] = await Promise.all([getDashboard(user.id), getSettings(user.id)]);
  const b = d.scoreBuckets;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-extrabold">Dashboard</h1><p className="text-sm text-slate-500">Your product research pipeline at a glance.</p></div>
        <Link href="/products/new" className="btn btn-primary">+ Add product</Link>
      </div>

      {!settings.rateConfirmed && <Notice kind="warn"><strong>Confirm your USD → DZD rate.</strong> Profit figures use a placeholder of {settings.usdToDzd} DZD until you set your real rate in <Link href="/settings" className="font-semibold underline">Settings</Link>.</Notice>}
      {!aiConfigured() && <Notice kind="info">AI analysis is off: set <code className="rounded bg-sky-100 px-1">ANTHROPIC_API_KEY</code> on the server to enable it. Everything else works without it.</Notice>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Products researched" value={d.total} href="/products" />
        <Stat label="Awaiting test" value={d.awaitingTesting} href="/products?status=AWAITING_TEST" tone="text-amber-600" />
        <Stat label="Approved" value={d.approved} href="/products?status=APPROVED" tone="text-emerald-700" />
        <Stat label="Rejected" value={d.rejected} href="/products?status=REJECTED" tone="text-red-600" />
      </div>

      {d.total === 0 ? (
        <div className="card card-pad py-12 text-center">
          <h2 className="text-lg font-bold">No products yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">Add your first product idea, enter what you've found (supplier price, evidence of demand and competition), and the app will score it.</p>
          <Link href="/products/new" className="btn btn-primary mt-4">Add your first product</Link>
        </div>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-5">
            <section className="card card-pad lg:col-span-3" aria-labelledby="best">
              <div className="mb-3 flex items-center justify-between"><h2 id="best" className="h-section">Best opportunities</h2><Link href="/products?sort=score&dir=desc" className="text-xs font-semibold text-teal-700 hover:underline">See all</Link></div>
              {d.bestOpportunities.length === 0 ? <p className="text-sm text-slate-500">No scored products yet — add costs and market evidence to a product.</p> : (
                <ul className="divide-y divide-slate-100">
                  {d.bestOpportunities.map((p) => (
                    <li key={p.id}>
                      <Link href={`/products/${p.id}`} className="flex items-center gap-3 py-2.5 hover:bg-slate-50">
                        <Thumb src={p.imageUrl} alt="" />
                        <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{p.nameFr}</span>{p.nameAr && <span dir="rtl" className="block truncate text-xs text-slate-500">{p.nameAr}</span>}</span>
                        <StatusBadge status={p.status} />
                        <ScoreBadge score={p.score} coverage={p.scoreCoverage} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-slate-500">Scores count missing data as 0. A grey score means less than 60% of the inputs are filled in.</p>
            </section>

            <section className="card card-pad lg:col-span-2" aria-labelledby="pipeline">
              <h2 id="pipeline" className="h-section mb-3">Pipeline</h2>
              <Bars rows={STATUSES.map((s) => ({ label: STATUS_LABEL[s], value: d.status[s], color: BAR[s] }))} />
            </section>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <section className="card card-pad" aria-labelledby="awaiting">
              <h2 id="awaiting" className="h-section mb-3">Awaiting testing</h2>
              {d.awaitingTestingList.length === 0 ? <p className="text-sm text-slate-500">Nothing queued. Move a researched product to “Awaiting test”.</p> : (
                <ul className="space-y-2">{d.awaitingTestingList.map((p) => (
                  <li key={p.id}><Link href={`/products/${p.id}`} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50"><span className="truncate font-medium">{p.nameFr}</span><ScoreBadge score={p.score} coverage={p.scoreCoverage} /></Link></li>
                ))}</ul>
              )}
            </section>
            <section className="card card-pad" aria-labelledby="quality">
              <h2 id="quality" className="h-section mb-3">Score distribution</h2>
              <Bars rows={[
                { label: "Strong (75+)", value: b.strong ?? 0, color: "bg-emerald-600" },
                { label: "Promising (60–74)", value: b.promising ?? 0, color: "bg-teal-600" },
                { label: "Marginal (40–59)", value: b.marginal ?? 0, color: "bg-amber-500" },
                { label: "Weak (<40)", value: b.weak ?? 0, color: "bg-red-500" },
              ]} />
              <p className="mt-3 text-xs text-slate-500"><strong className="tabular-nums">{d.needsMoreData}</strong> product{d.needsMoreData === 1 ? "" : "s"} still need more data before the score is meaningful.</p>
            </section>
            <section className="card card-pad" aria-labelledby="cats">
              <h2 id="cats" className="h-section mb-3">By category</h2>
              <Bars rows={d.categories.slice(0, 6).map((c) => ({ label: c.name, value: c.count, color: "bg-teal-600" }))} />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
