// End-to-end API test. Usage: BASE=http://localhost:3100 MOCK=http://127.0.0.1:4010 node scripts/e2e.mjs
// Requires the app to run with ANTHROPIC_BASE_URL=$MOCK, ANTHROPIC_API_KEY=test-key and a fresh database.
import ExcelJS from "exceljs";

const BASE = process.env.BASE || "http://localhost:3100";
const MOCK = process.env.MOCK || "http://127.0.0.1:4010";
let passed = 0, failed = 0;
const failures = [];

function check(name, cond, extra) {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; failures.push(name); console.log(`  FAIL ${name}${extra !== undefined ? "  -> " + JSON.stringify(extra).slice(0, 300) : ""}`); }
}
const section = (t) => console.log(`\n# ${t}`);

class Client {
  constructor(name) { this.name = name; this.cookie = ""; }
  async req(method, path, body, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (this.cookie) headers.cookie = this.cookie;
    let payload = body;
    if (body !== undefined && !(body instanceof FormData) && typeof body !== "string") { headers["content-type"] = "application/json"; payload = JSON.stringify(body); }
    const res = await fetch(BASE + path, { method, headers, body: payload, redirect: "manual" });
    const set = res.headers.getSetCookie?.() ?? [];
    for (const c of set) { const [kv] = c.split(";"); if (kv.endsWith("=") || /Max-Age=0/i.test(c)) this.cookie = ""; else this.cookie = kv; }
    const ct = res.headers.get("content-type") || "";
    let data = null;
    if (opts.raw) data = Buffer.from(await res.arrayBuffer());
    else if (ct.includes("json")) data = await res.json();
    else data = await res.text();
    return { status: res.status, data, headers: res.headers };
  }
  get(p, o) { return this.req("GET", p, undefined, o); }
  post(p, b, o) { return this.req("POST", p, b, o); }
  put(p, b, o) { return this.req("PUT", p, b, o); }
  patch(p, b, o) { return this.req("PATCH", p, b, o); }
  del(p, o) { return this.req("DELETE", p, undefined, o); }
}

const mockMode = (m) => fetch(`${MOCK}/__mode?m=${m}`);
const A = new Client("A"), B = new Client("B"), anon = new Client("anon");

// 1x1 transparent PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

try {
  section("auth");
  check("unauthenticated API access is rejected", (await anon.get("/api/products")).status === 401);
  check("unauthenticated dashboard is rejected", (await anon.get("/api/dashboard")).status === 401);
  let r = await A.post("/api/auth/register", { name: "Alice", email: "alice@example.com", password: "short" });
  check("weak password rejected with field error", r.status === 400 && r.data.fields?.password, r.data);
  r = await A.post("/api/auth/register", { name: "Alice", email: "not-an-email", password: "longenough1" });
  check("invalid email rejected", r.status === 400 && r.data.fields?.email, r.data);
  r = await A.post("/api/auth/register", { name: "Alice", email: "Alice@Example.com", password: "correct horse 1" });
  check("register succeeds and sets session cookie", r.status === 201 && A.cookie.startsWith("apf_session="), r);
  r = await anon.post("/api/auth/register", { name: "Alice2", email: "alice@example.com", password: "correct horse 1" });
  check("duplicate email (case-insensitive) rejected", r.status === 409, r);
  r = await anon.post("/api/auth/login", { email: "alice@example.com", password: "wrong password" });
  check("wrong password -> 401", r.status === 401);
  r = await anon.post("/api/auth/login", { email: "nobody@example.com", password: "whatever12" });
  check("unknown user -> 401 (same message)", r.status === 401 && r.data.error === "Invalid email or password");
  r = await B.post("/api/auth/register", { name: "Bob", email: "bob@example.com", password: "another pass 22" });
  check("second user can register when ALLOW_REGISTRATION=true", r.status === 201, r);
  r = await A.get("/api/auth/me");
  check("/me returns the current user", r.status === 200 && r.data.user.email === "alice@example.com", r.data);
  r = await A.req("POST", "/api/products", { nameFr: "x" }, { headers: { origin: "https://evil.example" } });
  check("cross-origin mutation blocked (CSRF defence)", r.status === 403, r);

  section("settings & categories");
  r = await A.get("/api/settings");
  check("default rate is an unconfirmed placeholder", r.status === 200 && r.data.rateConfirmed === false && r.data.usdToDzd === 135, r.data);
  r = await A.put("/api/settings", { usdToDzd: 0 });
  check("rate of 0 rejected", r.status === 400, r.data);
  r = await A.put("/api/settings", { usdToDzd: -5 });
  check("negative rate rejected", r.status === 400);
  r = await A.put("/api/settings", { usdToDzd: 100, defaultDeliveryDzd: 400, defaultAdCostDzd: 600 });
  check("rate saved and marked confirmed", r.status === 200 && r.data.rateConfirmed === true && r.data.usdToDzd === 100, r.data);
  r = await A.get("/api/categories");
  const cats = r.data.categories;
  check("10 default categories seeded with Arabic names", cats.length === 10 && cats.every((c) => c.nameAr), cats.length);
  r = await A.post("/api/categories", { name: "Seasonal Gifts", nameAr: "هدايا موسمية" });
  check("custom category created", r.status === 201 && r.data.id, r.data);
  const customCat = r.data.id;
  r = await A.post("/api/categories", { name: "Seasonal Gifts" });
  check("duplicate category name rejected", r.status === 409, r);
  r = await A.put(`/api/categories/${customCat}`, { name: "Gifts", nameAr: "هدايا" });
  check("category renamed", r.status === 200);
  const homeCat = cats.find((c) => c.name === "Home & Kitchen").id;
  const carCat = cats.find((c) => c.name === "Car Accessories").id;

  section("products: validation");
  r = await A.post("/api/products", {});
  check("missing French name rejected", r.status === 400 && r.data.fields?.nameFr, r.data);
  r = await A.post("/api/products", { nameFr: "X", supplierUrl: "javascript:alert(1)" });
  check("javascript: supplier URL rejected", r.status === 400 && r.data.fields?.supplierUrl, r.data);
  r = await A.post("/api/products", { nameFr: "X", chinaPriceUsd: -3 });
  check("negative price rejected", r.status === 400);
  r = await A.post("/api/products", { nameFr: "X", ownerId: "someone-else" });
  check("mass-assignment of ownerId rejected", r.status === 400, r.data);
  r = await A.post("/api/products", { nameFr: "X", categoryId: "does-not-exist" });
  check("unknown category rejected", r.status === 400, r.data);
  r = await A.post("/api/products", "{not json", { headers: { "content-type": "application/json" } });
  check("malformed JSON -> 400, not 500", r.status === 400, r.data);

  section("products: create, score, edit");
  r = await A.post("/api/products", { nameFr: "Mini projecteur LED", nameAr: "جهاز عرض صغير", categoryId: homeCat, status: "RESEARCHING", seasonality: "EVERGREEN", tags: ["gadget", "led"], supplierName: "Shenzhen Light Co", supplierUrl: "https://example.com/item/1" });
  check("minimal product created", r.status === 201 && r.data.id, r.data);
  const p1 = r.data.id;
  check("empty product: score 0, coverage 0, verdict INCOMPLETE", r.data.evaluation.score.total === 0 && r.data.evaluation.score.coverage === 0 && r.data.evaluation.score.verdict === "INCOMPLETE", r.data.evaluation.score);
  r = await A.patch(`/api/products/${p1}`, { chinaPriceUsd: 4, shippingCostUsd: 1, customsCostUsd: 0.5, deliveryCostDzd: 400, adCostPerOrderDzd: 600, sellingPriceDzd: 2500, weightGrams: 200, lengthCm: 10, widthCm: 10, heightCm: 5 });
  check("costs saved; profit computed with the confirmed rate", r.status === 200 && r.data.evaluation.profit.netProfitDzd === 950 && r.data.evaluation.profit.landedCostDzd === 550, r.data.evaluation?.profit);
  check("margin 38% => 20 pts, shipping 10 pts, coverage 35", r.data.evaluation.score.coverage === 35 && r.data.evaluation.score.total === 30, r.data.evaluation.score);
  r = await A.put(`/api/products/${p1}/signals`, { signals: [
    { kind: "DEMAND", rating: 4, source: "MANUAL", evidence: "Google Trends DZ: steady interest 2026", evidenceUrl: "https://trends.google.com/x" },
    { kind: "COMPETITION", rating: 2, source: "MANUAL", evidence: "9 active ads found in Meta Ad Library (DZ) on 2026-12-01" },
    { kind: "ADVERTISING", rating: 5, source: "MANUAL" },
    { kind: "UNIQUENESS", rating: 3, source: "MANUAL" },
  ] });
  // demand 4 => 18.75, competition 2 => 11.25, adv 5 => 15, uniq 3 => 5, margin 20, ship 10 => 80
  check("signals saved; full coverage; score 80", r.status === 200 && r.data.evaluation.score.coverage === 100 && r.data.evaluation.score.total === 80 && r.data.evaluation.score.verdict === "STRONG", r.data.evaluation?.score);
  check("evidence text persisted", r.data.signals.find((s) => s.kind === "COMPETITION").evidence.includes("Meta Ad Library"));
  r = await A.put(`/api/products/${p1}/signals`, { signals: [{ kind: "DEMAND", rating: 9, source: "MANUAL" }] });
  check("rating outside 1-5 rejected", r.status === 400);
  r = await A.put(`/api/products/${p1}/signals`, { signals: [{ kind: "VIRAL", rating: 3, source: "MANUAL" }] });
  check("unknown signal kind rejected", r.status === 400);
  r = await A.patch(`/api/products/${p1}`, { sellingPriceDzd: 1100 });
  check("score drops when margin collapses (cached score refreshed)", r.data.evaluation.score.components.find((c) => c.key === "margin").points === 0 && r.data.score < 80, r.data.score);
  r = await A.patch(`/api/products/${p1}`, { sellingPriceDzd: 2500, supplierName: "  ", status: "AWAITING_TEST" });
  check("blank string clears a text field; status changes", r.data.supplierName === null && r.data.status === "AWAITING_TEST", r.data.supplierName);
  r = await A.patch(`/api/products/${p1}`, { fieldSources: { sellingPriceDzd: "AI_ESTIMATE" } });
  check("a price can be tagged as an AI estimate and the score reflects it", r.data.evaluation.score.aiShare === 25 && r.data.fieldSources.sellingPriceDzd === "AI_ESTIMATE", r.data.evaluation.score);
  r = await A.patch(`/api/products/${p1}`, { fieldSources: {} });
  check("clearing the tag restores manual provenance", r.data.evaluation.score.aiShare === 0);

  // more products for list tests
  const mk = async (body) => (await A.post("/api/products", body)).data;
  const p2 = await mk({ nameFr: "Lampe de voiture", nameAr: "مصباح سيارة", categoryId: carCat, status: "IDEA", seasonality: "SEASONAL", seasonNote: "Summer travel", solvesProblem: true, problemSolved: "No light in cabin at night" });
  const p3 = await mk({ nameFr: "Tapis de yoga", categoryId: homeCat, status: "REJECTED", rejectionReason: "Saturated market", chinaPriceUsd: 5, sellingPriceDzd: 3000 });
  const p4 = await mk({ nameFr: "=HYPERLINK(\"http://evil\")", status: "APPROVED", notes: "line1, \"quoted\"\nline2" });
  check("4 extra products created", [p2, p3, p4].every((p) => p?.id));

  section("list: search, filter, sort, paginate");
  let l = (await A.get("/api/products")).data;
  check("lists all 4 products", l.total === 4 && l.items.length === 4, l.total);
  l = (await A.get("/api/products?q=" + encodeURIComponent("مصباح"))).data;
  check("search matches Arabic name", l.total === 1 && l.items[0].id === p2.id, l.total);
  l = (await A.get("/api/products?q=projecteur")).data;
  check("search matches French name (case-insensitive substring)", l.total === 1 && l.items[0].id === p1);
  l = (await A.get("/api/products?q=shenzhen")).data;
  check("search matches supplier name (cleared earlier => no hit)", l.total === 0);
  l = (await A.get("/api/products?q=LED")).data;
  check("search matches tag", l.total >= 1 && l.items.some((i) => i.id === p1), l.total);
  l = (await A.get(`/api/products?categoryId=${homeCat}`)).data;
  check("filter by category", l.total === 2);
  l = (await A.get("/api/products?categoryId=none")).data;
  check("filter by 'no category'", l.total === 1 && l.items[0].id === p4.id, l.total);
  l = (await A.get("/api/products?status=REJECTED")).data;
  check("filter by status", l.total === 1 && l.items[0].id === p3.id);
  l = (await A.get("/api/products?seasonality=SEASONAL")).data;
  check("filter by seasonal", l.total === 1 && l.items[0].id === p2.id);
  l = (await A.get("/api/products?seasonality=EVERGREEN")).data;
  check("filter by evergreen", l.total === 1 && l.items[0].id === p1);
  l = (await A.get("/api/products?solvesProblem=true")).data;
  check("filter: solves a real problem", l.total === 1 && l.items[0].id === p2.id);
  l = (await A.get("/api/products?minScore=70")).data;
  check("filter by min score", l.total === 1 && l.items[0].id === p1);
  l = (await A.get("/api/products?sort=score&dir=desc")).data;
  check("sorted by score desc, unscored last", l.items[0].id === p1 && l.items[0].score >= l.items[1].score, l.items.map((i) => i.score));
  l = (await A.get("/api/products?sort=name&dir=asc&pageSize=2&page=2")).data;
  check("pagination works", l.items.length === 2 && l.pages === 2 && l.page === 2, { n: l.items.length, pages: l.pages });
  r = await A.get("/api/products?status=BOGUS");
  check("invalid filter value -> 400", r.status === 400);
  r = await A.get("/api/products?pageSize=5000");
  check("page size is capped", r.status === 400);

  section("settings change re-scores products");
  const before = (await A.get(`/api/products/${p1}`)).data.evaluation.profit.netMarginPct;
  await A.put("/api/settings", { usdToDzd: 200, defaultDeliveryDzd: 400, defaultAdCostDzd: 600 });
  const afterList = (await A.get("/api/products?q=projecteur")).data.items[0];
  check("higher USD rate lowers cached margin", afterList.netMarginPct < before, { before, after: afterList.netMarginPct });
  await A.put("/api/settings", { usdToDzd: 100, defaultDeliveryDzd: 400, defaultAdCostDzd: 600 });

  section("tenant isolation");
  check("B cannot read A's product", (await B.get(`/api/products/${p1}`)).status === 404);
  check("B cannot edit A's product", (await B.patch(`/api/products/${p1}`, { nameFr: "hacked" })).status === 404);
  check("B cannot delete A's product", (await B.del(`/api/products/${p1}`)).status === 404);
  check("B cannot add signals to A's product", (await B.put(`/api/products/${p1}/signals`, { signals: [{ kind: "DEMAND", rating: 1, source: "MANUAL" }] })).status === 404);
  check("B cannot generate AI report for A's product", (await B.post(`/api/products/${p1}/reports`)).status === 404);
  check("B cannot download A's product PDF", (await B.get(`/api/products/${p1}/pdf`, { raw: true })).status === 404);
  check("B's list is empty", (await B.get("/api/products")).data.total === 0);
  check("B cannot assign A's category", (await B.post("/api/products", { nameFr: "t", categoryId: homeCat })).status === 400);
  check("B cannot delete A's category", (await B.del(`/api/categories/${homeCat}`)).status === 404);
  check("A's product unchanged", (await A.get(`/api/products/${p1}`)).data.nameFr === "Mini projecteur LED");

  section("AI report (mock provider)");
  await mockMode("ok");
  r = await A.get("/api/ai/status");
  check("AI status reports configured", r.status === 200 && r.data.configured === true, r.data);
  r = await A.post(`/api/products/${p1}/reports`);
  check("AI report generated and stored", r.status === 201 && r.data.report.content.pricing.recommendedDzd === 2900, r);
  const rid = r.data.report.id;
  const sent = await (await fetch(`${MOCK}/__requests`)).json();
  const last = sent.at(-1);
  check("API key sent in x-api-key header from env", last.headers["x-api-key"] === "test-key");
  check("forced tool-use for structured output", last.body.tool_choice?.name === "submit_report" && last.body.tools?.[0]?.input_schema?.type === "object");
  const prompt = last.body.messages[0].content;
  check("prompt carries the user's collected evidence", prompt.includes("9 active ads found in Meta Ad Library"));
  check("prompt does not leak account data (email/name)", !/alice@example\.com|Alice/.test(prompt + last.body.system));
  check("system prompt forbids invented statistics", /NO live market data/.test(last.body.system));
  r = await A.get(`/api/products/${p1}`);
  check("report listed on product", r.data.aiReports.length === 1 && r.data.aiReports[0].id === rid);
  r = await A.post(`/api/products/${p1}/reports/${rid}/apply`, { signals: true, price: true, costs: true });
  check("default apply never overwrites manual signals", r.status === 200 && r.data.skipped.includes("signal:DEMAND") && r.data.product.signals.find((s) => s.kind === "DEMAND").source === "MANUAL", r.data.skipped);
  check("default apply never overwrites a manual price", r.data.skipped.includes("sellingPriceDzd") && r.data.product.sellingPriceDzd === 2500);
  const p2full = (await A.get(`/api/products/${p2.id}`)).data;
  r = await A.post(`/api/products/${p2.id}/reports`);
  const rid2 = r.data.report.id;
  r = await A.post(`/api/products/${p2.id}/reports/${rid2}/apply`, { signals: true, price: true, costs: true });
  const ap = r.data.product;
  check("on a blank product the AI fills gaps, tagged AI_ESTIMATE", ap.sellingPriceDzd === 2900 && ap.fieldSources.sellingPriceDzd === "AI_ESTIMATE" && ap.fieldSources.shippingCostUsd === "AI_ESTIMATE", ap.fieldSources);
  check("AI signals are labelled AI_ESTIMATE with a no-live-data note", ap.signals.length === 4 && ap.signals.every((s) => s.source === "AI_ESTIMATE" && /no live data/.test(s.evidence)));
  check("score marks its AI dependence", ap.evaluation.score.aiShare === 100 || ap.evaluation.score.aiShare >= 75, ap.evaluation.score);
  void p2full;
  r = await A.post(`/api/products/${p1}/reports/${rid}/apply`, { signals: true, price: true, costs: true, overwriteManual: true });
  check("explicit overwrite replaces manual values", r.data.product.signals.find((s) => s.kind === "DEMAND").source === "AI_ESTIMATE" && r.data.product.sellingPriceDzd === 2900);
  // restore manual data on p1
  await A.put(`/api/products/${p1}/signals`, { signals: [{ kind: "DEMAND", rating: 4, source: "MANUAL", evidence: "Google Trends DZ: steady interest 2026" }, { kind: "COMPETITION", rating: 2, source: "MANUAL", evidence: "9 active ads" }, { kind: "ADVERTISING", rating: 5, source: "MANUAL" }, { kind: "UNIQUENESS", rating: 3, source: "MANUAL" }] });
  await A.patch(`/api/products/${p1}`, { sellingPriceDzd: 2500, fieldSources: {} });
  for (const [mode, status, msg] of [["401", 502, /rejected the API key/], ["429", 429, /rate limit/], ["500", 502, /provider error/], ["bad", 502, /unexpected format/], ["text", 502, /structured report/]]) {
    await mockMode(mode);
    r = await A.post(`/api/products/${p1}/reports`);
    check(`provider failure '${mode}' gives a clear ${status} error`, r.status === status && msg.test(r.data.error), r.data);
  }
  await mockMode("ok");
  check("failed attempts stored nothing", (await A.get(`/api/products/${p1}`)).data.aiReports.length === 1);
  r = await A.del(`/api/products/${p1}/reports/${rid}`);
  check("report can be deleted", r.status === 200 && (await A.get(`/api/products/${p1}`)).data.aiReports.length === 0);
  r = await A.post(`/api/products/${p1}/reports`); // keep one for export tests
  check("regenerate works", r.status === 201);

  section("export");
  r = await A.get("/api/export?format=csv", { raw: true });
  const csv = r.data.toString("utf8");
  check("CSV: 200, text/csv, attachment", r.status === 200 && r.headers.get("content-type").startsWith("text/csv") && /attachment/.test(r.headers.get("content-disposition")));
  check("CSV: starts with UTF-8 BOM and keeps Arabic", csv.startsWith("﻿") && csv.includes("جهاز عرض صغير"));
  check("CSV: formula injection neutralised", csv.includes(`"'=HYPERLINK`) && !/(^|,)=HYPERLINK/m.test(csv));
  check("CSV: multi-line quoted notes stay in one cell", csv.includes('"line1, ""quoted""\nline2"'));
  check("CSV: provenance columns present", csv.includes("Demand source") && csv.includes("Collected/entered"));
  r = await A.get("/api/export?format=csv&status=APPROVED", { raw: true });
  check("CSV: respects filters", r.status === 200 && r.data.toString().split("\r\n").filter(Boolean).length === 2);
  r = await A.get("/api/export?format=csv&q=zzzzzz", { raw: true });
  check("CSV: empty result -> 404 with message", r.status === 404);
  r = await A.get("/api/export?format=docx");
  check("unknown format -> 400", r.status === 400);
  r = await A.get("/api/export?format=xlsx", { raw: true });
  check("XLSX: 200 with correct mime", r.status === 200 && r.headers.get("content-type").includes("spreadsheetml"));
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(r.data);
  const ws = wb.getWorksheet("Products");
  check("XLSX: header + 4 data rows, plus provenance sheet", ws.rowCount === 5 && !!wb.getWorksheet("About this data"), ws.rowCount);
  const hdr = ws.getRow(1).values;
  const priceCol = hdr.indexOf("Selling price (DZD)");
  const aiRow = [2, 3, 4, 5].map((i) => ws.getRow(i)).find((row) => row.getCell(1).value === "Lampe de voiture");
  check("XLSX: AI-estimated cells are highlighted", aiRow.getCell(priceCol).fill?.fgColor?.argb === "FFFDE68A", aiRow.getCell(priceCol).fill);
  const evilRow = [2, 3, 4, 5].map((i) => ws.getRow(i)).find((row) => String(row.getCell(1).value).includes("HYPERLINK"));
  check("XLSX: formula injection neutralised", String(evilRow.getCell(1).value).startsWith("'="), evilRow.getCell(1).value);
  r = await A.get("/api/export?format=pdf", { raw: true });
  check("PDF list report: %PDF header", r.status === 200 && r.data.subarray(0, 4).toString() === "%PDF" && r.headers.get("content-type") === "application/pdf", r.status);
  r = await A.get(`/api/products/${p1}/pdf`, { raw: true });
  check("PDF product report: %PDF header, non-trivial size", r.status === 200 && r.data.subarray(0, 4).toString() === "%PDF" && r.data.length > 5000, r.data.length);
  const fs = await import("node:fs");
  fs.mkdirSync("/tmp/apf-e2e", { recursive: true });
  fs.writeFileSync("/tmp/apf-e2e/product.pdf", r.data);
  fs.writeFileSync("/tmp/apf-e2e/list.pdf", (await A.get("/api/export?format=pdf", { raw: true })).data);
  fs.writeFileSync("/tmp/apf-e2e/products.xlsx", (await A.get("/api/export?format=xlsx", { raw: true })).data);

  section("uploads");
  let fd = new FormData(); fd.set("file", new File([PNG], "x.png", { type: "image/png" }));
  r = await A.post("/api/uploads", fd);
  check("PNG upload accepted", r.status === 201 && /^\/api\/uploads\/[a-f0-9-]{36}\.png$/.test(r.data.url), r);
  const imgUrl = r.data.url;
  r = await anon.get(imgUrl, { raw: true });
  check("uploaded image is served with the right type and nosniff", r.status === 200 && r.headers.get("content-type") === "image/png" && r.headers.get("x-content-type-options") === "nosniff");
  fd = new FormData(); fd.set("file", new File(["<script>alert(1)</script>"], "evil.png", { type: "image/png" }));
  check("non-image disguised as .png rejected (magic-byte check)", (await A.post("/api/uploads", fd)).status === 415);
  fd = new FormData(); fd.set("file", new File([Buffer.concat([PNG, Buffer.alloc(3.5 * 1024 * 1024)])], "big.png", { type: "image/png" }));
  check("oversized image rejected", (await A.post("/api/uploads", fd)).status === 413);
  check("upload requires login", (await anon.post("/api/uploads", fd)).status === 401);
  check("path traversal in file name rejected", (await anon.get("/api/uploads/..%2F..%2F.env", { raw: true })).status === 404);
  check("unknown upload -> 404", (await anon.get("/api/uploads/00000000-0000-0000-0000-000000000000.png", { raw: true })).status === 404);
  r = await A.patch(`/api/products/${p1}`, { imageUrl: imgUrl });
  check("product accepts an uploaded image URL", r.status === 200 && r.data.imageUrl === imgUrl);
  r = await A.patch(`/api/products/${p1}`, { imageUrl: "https://cdn.example.com/a.jpg" });
  check("product accepts a remote image URL", r.status === 200);
  r = await A.patch(`/api/products/${p1}`, { imageUrl: "/api/uploads/../../etc/passwd" });
  check("crafted local image path rejected", r.status === 400);

  section("dashboard");
  r = await A.get("/api/dashboard");
  const d = r.data;
  check("totals", d.total === 4 && d.status.APPROVED === 1 && d.status.REJECTED === 1 && d.approved === 1 && d.rejected === 1, d);
  check("awaiting-test count and list", d.awaitingTesting === 1 && d.awaitingTestingList[0].id === p1);
  check("best opportunities exclude rejected/approved, sorted by score", d.bestOpportunities.every((p) => !["REJECTED", "APPROVED"].includes(p.status)) && d.bestOpportunities[0].score >= (d.bestOpportunities[1]?.score ?? 0), d.bestOpportunities);
  check("category breakdown sums to total", d.categories.reduce((a, c) => a + c.count, 0) === 4);
  check("needs-more-data count present", typeof d.needsMoreData === "number" && d.needsMoreData >= 2, d.needsMoreData);
  check("B's dashboard is empty", (await B.get("/api/dashboard")).data.total === 0);

  section("delete & logout");
  r = await A.del(`/api/categories/${homeCat}`);
  check("deleting a category keeps its products (uncategorised)", r.status === 200 && (await A.get(`/api/products/${p1}`)).data.category === null);
  r = await A.del(`/api/products/${p3.id}`);
  check("product deleted", r.status === 200 && (await A.get(`/api/products/${p3.id}`)).status === 404);
  check("delete is not repeatable (404)", (await A.del(`/api/products/${p3.id}`)).status === 404);
  r = await A.post("/api/auth/logout");
  check("logout clears the session", r.status === 200 && (await A.get("/api/products")).status === 401);
} catch (e) {
  failed++; failures.push("UNCAUGHT: " + e.message);
  console.error(e);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) { console.log("Failures:\n - " + failures.join("\n - ")); process.exit(1); }
