import PDFDocument from "pdfkit";
import path from "node:path";
import { SEASONALITY_LABEL, STATUS_LABEL, SIGNAL_META, SIGNAL_KINDS, type SourcedField } from "@/lib/constants";
import { computeProfit } from "@/lib/profit";
import { VERDICT_LABEL } from "@/lib/scoring";
import { aiReportSchema } from "../ai/schema";
import type { ExportProduct } from "./data";

const FONT = path.join(process.cwd(), "assets/fonts/DejaVuSans.ttf");
const FONT_BOLD = path.join(process.cwd(), "assets/fonts/DejaVuSans-Bold.ttf");

const C = { ink: "#0f172a", muted: "#64748b", line: "#e2e8f0", brand: "#0f766e", ai: "#b45309", aiBg: "#fef3c7", ok: "#15803d", bad: "#b91c1c" };
const M = 40; // page margin
const ARABIC = /[؀-ۿݐ-ݿ]/;
const NBSP = " ";

type Doc = PDFKit.PDFDocument;

function create() {
  const doc = new PDFDocument({ size: "A4", margin: M, bufferPages: true, info: { Title: "Algeria Product Finder AI", Creator: "Algeria Product Finder AI" } });
  doc.registerFont("body", FONT);
  doc.registerFont("bold", FONT_BOLD);
  doc.font("body");
  return doc;
}

function finish(doc: Doc, footer: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0; // allow writing in the footer zone without triggering a new page
      doc.font("body").fontSize(7.5).fillColor(C.muted);
      doc.text(footer, M, doc.page.height - 28, { width: doc.page.width - 2 * M - 60, lineBreak: false });
      doc.text(`Page ${i + 1} / ${range.count}`, doc.page.width - M - 60, doc.page.height - 28, { width: 60, align: "right", lineBreak: false });
    }
    doc.end();
  });
}

const usable = (doc: Doc) => doc.page.width - 2 * M;
function ensure(doc: Doc, h: number) {
  if (doc.y + h > doc.page.height - M - 20) doc.addPage();
}

/**
 * Arabic text: pdfkit shapes + reorders pure RTL runs correctly, but drops ordinary spaces in them,
 * so words are joined with no-break spaces and wrapped manually. Right-aligned.
 */
function arabic(doc: Doc, text: string, x: number, y: number, width: number, size: number, color = C.ink) {
  doc.font("body").fontSize(size).fillColor(color);
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? cur + NBSP + w : w;
    if (cur && doc.widthOfString(next) > width) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  const lh = doc.currentLineHeight(true);
  lines.forEach((l, i) => doc.text(l, x, y + i * lh, { width, align: "right", lineBreak: false }));
  return lines.length * lh;
}

/** Flowing paragraph that handles Arabic and Latin. */
function para(doc: Doc, text: string, opts: { size?: number; color?: string; bold?: boolean; indent?: number; bullet?: boolean } = {}) {
  const size = opts.size ?? 9.5;
  const indent = opts.indent ?? 0;
  const x = M + indent;
  const w = usable(doc) - indent;
  if (ARABIC.test(text)) {
    doc.font("body").fontSize(size);
    const h = Math.max(doc.currentLineHeight(true), 12) * Math.ceil(doc.widthOfString(text.replace(/\s+/g, NBSP)) / w + 0.01);
    ensure(doc, h);
    const used = arabic(doc, text, x, doc.y, w, size, opts.color);
    doc.y += used + 3;
    return;
  }
  doc.font(opts.bold ? "bold" : "body").fontSize(size).fillColor(opts.color ?? C.ink);
  const t = opts.bullet ? `•  ${text}` : text;
  ensure(doc, doc.heightOfString(t, { width: w - (opts.bullet ? 10 : 0) }) + 2);
  doc.text(t, x + (opts.bullet ? 0 : 0), doc.y, { width: w, lineGap: 1.5 });
  doc.y += 2;
}

function h1(doc: Doc, text: string) {
  ensure(doc, 40);
  doc.moveDown(0.6);
  doc.font("bold").fontSize(12).fillColor(C.brand).text(text, M, doc.y);
  const y = doc.y + 2;
  doc.moveTo(M, y).lineTo(M + usable(doc), y).strokeColor(C.line).lineWidth(1).stroke();
  doc.y = y + 6;
}

function h2(doc: Doc, text: string) {
  ensure(doc, 30);
  doc.font("bold").fontSize(9.5).fillColor(C.ink).text(text, M, doc.y + 2);
  doc.y += 2;
}

function badge(doc: Doc, text: string, x: number, y: number, ai: boolean) {
  doc.font("bold").fontSize(7);
  const w = doc.widthOfString(text) + 8;
  doc.roundedRect(x, y - 1, w, 11, 2).fill(ai ? C.aiBg : "#ccfbf1");
  doc.fillColor(ai ? C.ai : C.brand).text(text, x + 4, y + 1.5, { lineBreak: false });
  return w;
}

function kv(doc: Doc, rows: [string, string, "ai" | "manual" | null][]) {
  for (const [k, v, s] of rows) {
    ensure(doc, 16);
    const y = doc.y;
    doc.font("body").fontSize(9).fillColor(C.muted).text(k, M, y, { width: 170, lineBreak: false });
    doc.font("bold").fontSize(9).fillColor(C.ink).text(v, M + 175, y, { width: s ? 150 : usable(doc) - 175, lineBreak: false });
    if (s) badge(doc, s === "ai" ? "AI ESTIMATE" : "ENTERED", M + 335, y, s === "ai");
    doc.y = y + 15;
  }
}

const fmtN = (n: number | null | undefined, d = 0) => (n == null ? "—" : n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const fmtPct = (n: number | null | undefined) => (n == null ? "—" : `${(n * 100).toFixed(1)}%`);
const date = (d: Date) => d.toISOString().slice(0, 10);

function srcOf(p: ExportProduct, f: SourcedField): "ai" | "manual" | null {
  if ((p as unknown as Record<string, unknown>)[f] == null) return null;
  return ((p.fieldSources ?? {}) as Record<string, string>)[f] === "AI_ESTIMATE" ? "ai" : "manual";
}

function titleBlock(doc: Doc, title: string, sub: string) {
  doc.rect(0, 0, doc.page.width, 6).fill(C.brand);
  doc.font("bold").fontSize(8).fillColor(C.brand).text("ALGERIA PRODUCT FINDER AI", M, 22);
  doc.font("bold").fontSize(18).fillColor(C.ink).text(title, M, 36, { width: usable(doc) });
  doc.font("body").fontSize(8.5).fillColor(C.muted).text(sub, M, doc.y + 2, { width: usable(doc) });
  doc.y += 6;
}

export async function buildProductPdf(p: ExportProduct, meta: { usdToDzd: number; rateConfirmed: boolean }): Promise<Buffer> {
  const doc = create();
  const s = p.evaluation.score;
  const pr = p.evaluation.profit;

  titleBlock(doc, p.nameFr, `Research report · generated ${date(new Date())} · ${p.category?.name ?? "Uncategorised"} · ${STATUS_LABEL[p.status]} · ${SEASONALITY_LABEL[p.seasonality]}`);
  if (p.nameAr) {
    const h = arabic(doc, p.nameAr, M, doc.y, usable(doc), 14);
    doc.y += h + 4;
  }

  // Score card
  ensure(doc, 70);
  const top = doc.y + 4;
  doc.roundedRect(M, top, usable(doc), 54, 6).fill("#f1f5f9");
  doc.font("bold").fontSize(28);
  const scoreW = doc.widthOfString(String(s.total));
  doc.fillColor(C.brand).text(String(s.total), M + 14, top + 8, { lineBreak: false });
  doc.font("body").fontSize(9).fillColor(C.muted).text("/ 100", M + 14 + scoreW + 6, top + 24, { lineBreak: false });
  doc.font("bold").fontSize(11).fillColor(C.ink).text(VERDICT_LABEL[s.verdict], M + 120, top + 10, { lineBreak: false });
  doc.font("body").fontSize(8.5).fillColor(C.muted).text(
    `Data coverage ${s.coverage}% · ${s.aiShare}% of the known score rests on AI estimates.\nMissing data counts as 0 points; the score is a prioritisation aid, not a sales forecast.`,
    M + 120, top + 25, { width: usable(doc) - 135 },
  );
  doc.y = top + 62;

  if (!meta.rateConfirmed) para(doc, `Note: the USD→DZD rate (${meta.usdToDzd}) is an unconfirmed default. Set your real rate in Settings.`, { size: 8.5, color: C.ai });

  h1(doc, "Unit economics");
  kv(doc, [
    ["China price (USD / unit)", fmtN(p.chinaPriceUsd, 2), srcOf(p, "chinaPriceUsd")],
    ["Shipping (USD / unit)", fmtN(p.shippingCostUsd, 2), srcOf(p, "shippingCostUsd")],
    ["Customs (USD / unit)", fmtN(p.customsCostUsd, 2), srcOf(p, "customsCostUsd")],
    [`Exchange rate (1 USD = DZD)`, fmtN(meta.usdToDzd, 2), null],
    ["Landed cost (DZD)", fmtN(pr.landedCostDzd), null],
    ["Algerian delivery (DZD / order)", fmtN(p.deliveryCostDzd), srcOf(p, "deliveryCostDzd")],
    ["Ad cost per order (DZD)", fmtN(p.adCostPerOrderDzd), srcOf(p, "adCostPerOrderDzd")],
    ["Selling price (DZD)", fmtN(p.sellingPriceDzd), srcOf(p, "sellingPriceDzd")],
    ["Net profit per order (DZD)", fmtN(pr.netProfitDzd), null],
    ["Net margin", fmtPct(pr.netMarginPct), null],
    ["Break-even ad cost per order (DZD)", fmtN(pr.breakEvenAdCostDzd), null],
    ["Break-even ROAS", pr.breakEvenRoas == null ? "—" : pr.breakEvenRoas.toFixed(2), null],
  ]);
  if (pr.assumedZero.length) para(doc, `Blank costs treated as 0 (profit is optimistic): ${pr.assumedZero.join(", ")}.`, { size: 8.5, color: C.ai });

  h1(doc, "Score breakdown");
  for (const c of s.components) {
    ensure(doc, 28);
    const y = doc.y;
    doc.font("bold").fontSize(9).fillColor(C.ink).text(c.label, M, y, { width: 150, lineBreak: false });
    doc.font("bold").fontSize(9).fillColor(c.points == null ? C.muted : C.ink).text(c.points == null ? `— / ${c.max}` : `${c.points} / ${c.max}`, M + 155, y, { width: 60, lineBreak: false });
    if (c.source) badge(doc, c.source === "AI_ESTIMATE" ? "AI ESTIMATE" : c.source === "COMPUTED" ? "FROM SPECS" : "ENTERED", M + 220, y, c.source === "AI_ESTIMATE");
    else badge(doc, "NO DATA", M + 220, y, false);
    doc.font("body").fontSize(8).fillColor(C.muted).text(c.detail, M + 300, y, { width: usable(doc) - 300 });
    doc.y = Math.max(doc.y, y + 14) + 3;
  }

  h1(doc, "Market signals");
  para(doc, "Ratings are only as good as their evidence. 'Entered' signals come from your own research; 'AI estimate' signals are guesses from general knowledge, with no live data.", { size: 8.5, color: C.muted });
  for (const k of SIGNAL_KINDS) {
    const sg = p.signals.find((x) => x.kind === k);
    const meta2 = SIGNAL_META[k];
    ensure(doc, 34);
    const y = doc.y;
    doc.font("bold").fontSize(9).fillColor(C.ink).text(meta2.label, M, y, { width: 150, lineBreak: false });
    if (sg) {
      doc.font("body").fontSize(9).text(`${sg.rating}/5 · ${meta2.scale[sg.rating - 1]}`, M + 155, y, { width: 140, lineBreak: false });
      badge(doc, sg.source === "AI_ESTIMATE" ? "AI ESTIMATE" : "ENTERED", M + 300, y, sg.source === "AI_ESTIMATE");
      doc.y = y + 14;
      if (sg.evidence) para(doc, sg.evidence, { size: 8.5, color: C.muted, indent: 8 });
      if (sg.evidenceUrl) para(doc, sg.evidenceUrl, { size: 7.5, color: C.brand, indent: 8 });
    } else {
      doc.font("body").fontSize(9).fillColor(C.muted).text("Not assessed", M + 155, y, { lineBreak: false });
      doc.y = y + 14;
    }
  }

  h1(doc, "Product details");
  kv(doc, [
    ["Supplier", p.supplierName ?? "—", null],
    ["Weight", p.weightGrams ? `${p.weightGrams} g` : "—", null],
    ["Dimensions (cm)", p.lengthCm && p.widthCm && p.heightCm ? `${p.lengthCm} × ${p.widthCm} × ${p.heightCm}` : "—", null],
    ["Fragile / restrictions", `${p.isFragile ? "Fragile" : "Not fragile"} / ${p.hasRestrictions ? "Restricted" : "No restrictions"}`, null],
    ["Solves a real problem", p.solvesProblem == null ? "Unknown" : p.solvesProblem ? "Yes" : "No", null],
  ]);
  if (p.supplierUrl) para(doc, `Supplier link: ${p.supplierUrl}`, { size: 8, color: C.brand });
  if (p.problemSolved) { h2(doc, "Problem solved"); para(doc, p.problemSolved); }
  if (p.targetAudience) { h2(doc, "Target audience (your notes)"); para(doc, p.targetAudience); }
  if (p.notes) { h2(doc, "Notes"); para(doc, p.notes); }
  if (p.status === "REJECTED" && p.rejectionReason) { h2(doc, "Rejection reason"); para(doc, p.rejectionReason, { color: C.bad }); }

  const rep = p.aiReports[0];
  const parsed = rep ? aiReportSchema.safeParse(rep.content) : null;
  if (rep && parsed?.success) {
    const a = parsed.data;
    doc.addPage();
    h1(doc, "AI analysis — ESTIMATE, not market data");
    ensure(doc, 36);
    const y = doc.y;
    doc.roundedRect(M, y, usable(doc), 30, 4).fill(C.aiBg);
    doc.font("body").fontSize(8.5).fillColor(C.ai).text(
      `Generated ${date(rep.createdAt)} by ${rep.model}. The model has no live data: nothing below is a measured sales, demand or competitor figure. Verify the items under "Data gaps" before spending.`,
      M + 8, y + 5, { width: usable(doc) - 16 },
    );
    doc.y = y + 38;
    para(doc, a.summary);
    h2(doc, "Advantages"); a.advantages.forEach((t) => para(doc, t, { bullet: true, indent: 6 }));
    h2(doc, "Disadvantages"); a.disadvantages.forEach((t) => para(doc, t, { bullet: true, indent: 6 }));
    h2(doc, "Target audience"); para(doc, a.targetAudience.summary); a.targetAudience.segments.forEach((t) => para(doc, t, { bullet: true, indent: 6 }));
    h2(doc, "Likely objections and answers");
    a.objections.forEach((o) => { para(doc, o.objection, { bold: true, indent: 6 }); para(doc, o.response, { indent: 14, color: C.muted }); });

    h2(doc, "Suggested selling price (AI estimate)");
    para(doc, `Range ${fmtN(a.pricing.minDzd)} – ${fmtN(a.pricing.maxDzd)} DZD · recommended ${fmtN(a.pricing.recommendedDzd)} DZD`, { bold: true, indent: 6 });
    para(doc, a.pricing.rationale, { indent: 6, color: C.muted });
    const at = computeProfit({ ...p, usdToDzd: meta.usdToDzd, sellingPriceDzd: a.pricing.recommendedDzd });
    para(doc, at.netProfitDzd == null ? "Estimated profit: enter a China price to compute it." : `Estimated profit at the recommended price (computed by the app from your costs, not by the AI): ${fmtN(at.netProfitDzd)} DZD per order (${fmtPct(at.netMarginPct)} margin).`, { indent: 6, bold: true });
    if (at.assumedZero.length) para(doc, `Blank costs treated as 0: ${at.assumedZero.join(", ")}.`, { indent: 6, size: 8.5, color: C.ai });

    h2(doc, "Marketing strategy");
    para(doc, "Angles", { bold: true, indent: 6, size: 9 }); a.marketing.angles.forEach((t) => para(doc, t, { bullet: true, indent: 12 }));
    para(doc, "Ad hooks (FR / AR)", { bold: true, indent: 6, size: 9 });
    a.marketing.hooks.forEach((hk) => { para(doc, hk.fr, { bullet: true, indent: 12 }); para(doc, hk.ar, { indent: 12 }); });
    para(doc, "Creative ideas", { bold: true, indent: 6, size: 9 }); a.marketing.creativeIdeas.forEach((t) => para(doc, t, { bullet: true, indent: 12 }));
    para(doc, "Offer ideas", { bold: true, indent: 6, size: 9 }); a.marketing.offerIdeas.forEach((t) => para(doc, t, { bullet: true, indent: 12 }));
    para(doc, "Placements", { bold: true, indent: 6, size: 9 }); a.marketing.placements.forEach((t) => para(doc, t, { bullet: true, indent: 12 }));

    h2(doc, "Testing recommendation");
    para(doc, `Budget ≈ ${fmtN(a.testing.suggestedBudgetDzd)} DZD over ${a.testing.durationDays} days · ${a.testing.creativesToTest} creatives`, { bold: true, indent: 6 });
    para(doc, "Scale if", { bold: true, indent: 6, size: 9 }); a.testing.successCriteria.forEach((t) => para(doc, t, { bullet: true, indent: 12 }));
    para(doc, "Stop if", { bold: true, indent: 6, size: 9 }); a.testing.stopCriteria.forEach((t) => para(doc, t, { bullet: true, indent: 12 }));
    if (a.testing.notes) para(doc, a.testing.notes, { indent: 6, color: C.muted });

    h2(doc, "Data gaps — verify with real data");
    a.dataGaps.forEach((t) => para(doc, t, { bullet: true, indent: 6 }));
  } else {
    h1(doc, "AI analysis");
    para(doc, "No AI analysis has been generated for this product yet.", { color: C.muted });
  }

  return finish(doc, `Algeria Product Finder AI · ${p.nameFr.slice(0, 40)} · AI estimates are labelled`);
}

export async function buildListPdf(rows: ExportProduct[], meta: { usdToDzd: number; rateConfirmed: boolean; filterNote: string }): Promise<Buffer> {
  const doc = create();
  titleBlock(doc, "Product research summary", `${rows.length} product${rows.length === 1 ? "" : "s"} · ${meta.filterNote} · generated ${date(new Date())} · 1 USD = ${meta.usdToDzd} DZD${meta.rateConfirmed ? "" : " (unconfirmed default)"}`);
  para(doc, "Scores count missing data as 0. 'Cov' = % of the score backed by data; 'AI' = % of that backed by AI estimates rather than your own research.", { size: 8, color: C.muted });

  const cols = [
    { h: "Product", w: 140 }, { h: "Category", w: 78 }, { h: "Status", w: 62 }, { h: "Score", w: 34 }, { h: "Cov", w: 32 }, { h: "AI", w: 32 },
    { h: "Price DZD", w: 52 }, { h: "Profit", w: 45 }, { h: "Margin", w: 40 },
  ];
  const drawHead = () => {
    const y = doc.y + 4;
    doc.rect(M, y - 2, usable(doc), 15).fill(C.brand);
    let x = M + 3;
    doc.font("bold").fontSize(8).fillColor("#ffffff");
    for (const c of cols) { doc.text(c.h, x, y + 1, { width: c.w - 4, lineBreak: false }); x += c.w; }
    doc.y = y + 16;
  };
  drawHead();
  rows.forEach((p, i) => {
    const hasAr = !!p.nameAr;
    const rowH = hasAr ? 26 : 16;
    if (doc.y + rowH > doc.page.height - M - 20) { doc.addPage(); drawHead(); }
    const y = doc.y;
    if (i % 2 === 0) doc.rect(M, y - 1, usable(doc), rowH).fill("#f8fafc");
    const s = p.evaluation.score;
    const pr = p.evaluation.profit;
    const cells = [p.nameFr, p.category?.name ?? "—", STATUS_LABEL[p.status], String(s.total), `${s.coverage}%`, `${s.aiShare}%`, fmtN(p.sellingPriceDzd), fmtN(pr.netProfitDzd), fmtPct(pr.netMarginPct) + (pr.assumedZero.length && pr.netMarginPct != null ? "*" : "")];
    let x = M + 3;
    doc.font("body").fontSize(8).fillColor(C.ink);
    cells.forEach((t, ci) => {
      if (ci === 3) doc.font("bold");
      doc.text(t, x, y + 2, { width: cols[ci].w - 5, height: 11, ellipsis: true });
      if (ci === 3) doc.font("body");
      x += cols[ci].w;
    });
    if (hasAr) arabic(doc, p.nameAr!, M + 3, y + 13, cols[0].w - 8, 7.5, C.muted);
    doc.y = y + rowH + 1;
  });
  if (rows.length === 0) para(doc, "No products match the current filters.", { color: C.muted });
  else if (rows.some((p) => p.evaluation.profit.assumedZero.length && p.evaluation.profit.netMarginPct != null)) {
    doc.moveDown(0.5);
    para(doc, "* Some cost fields are blank and were counted as 0, so profit and margin are optimistic. See the full product report.", { size: 8, color: C.ai });
  }
  return finish(doc, "Algeria Product Finder AI · summary report");
}
