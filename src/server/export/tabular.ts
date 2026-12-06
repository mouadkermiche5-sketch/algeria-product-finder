import ExcelJS from "exceljs";
import { toCsv } from "@/lib/csv";
import { columns } from "./columns";
import type { ExportProduct } from "./data";

export function buildCsv(rows: ExportProduct[]) {
  return toCsv(columns.map((c) => c.header), rows.map((p) => columns.map((c) => c.get(p))));
}

/** Excel text cells starting with = + - @ are formulas: neutralise them, as for CSV. */
const safe = (v: unknown) => (typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export async function buildXlsx(rows: ExportProduct[], meta: { usdToDzd: number; rateConfirmed: boolean }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Algeria Product Finder AI";
  wb.created = new Date();

  const ws = wb.addWorksheet("Products", { views: [{ state: "frozen", xSplit: 1, ySplit: 1 }] });
  ws.columns = columns.map((c) => ({ header: c.header, width: c.width, style: c.fmt ? { numFmt: c.fmt } : {} }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.alignment = { vertical: "middle", wrapText: true };
  head.height = 32;
  head.eachCell((cell) => (cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } }));

  rows.forEach((p, i) => {
    const row = ws.addRow(columns.map((c) => {
      const v = c.get(p);
      return v === undefined ? null : (safe(v) as ExcelJS.CellValue);
    }));
    columns.forEach((c, ci) => {
      if (c.ai?.(p)) {
        row.getCell(ci + 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFDE68A" } };
      }
    });
    if (i === 0) row.commit();
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };

  const about = wb.addWorksheet("About this data");
  about.getColumn(1).width = 110;
  [
    "Algeria Product Finder AI — export",
    `Generated: ${new Date().toISOString()}`,
    `Exchange rate used: 1 USD = ${meta.usdToDzd} DZD${meta.rateConfirmed ? "" : " (DEFAULT PLACEHOLDER — not yet confirmed by the user)"}`,
    "",
    "Data provenance",
    "• Cells with a yellow background are AI ESTIMATES. They are not market data.",
    "• All other values were entered or collected by the user (see each signal's 'source' and 'evidence' columns).",
    "• The score (0-100) counts missing data as zero. 'Data coverage %' shows how much of the score rests on real inputs;",
    "  '% of score from AI estimates' shows how much rests on AI guesses.",
    "• Net profit = selling price − (China price + shipping + customs) × rate − Algerian delivery − ad cost per order. Blank costs count as 0.",
  ].forEach((t, i) => {
    const c = about.getCell(i + 1, 1);
    c.value = t;
    if (i === 0 || t === "Data provenance") c.font = { bold: true, size: i === 0 ? 14 : 11 };
    c.alignment = { wrapText: true };
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}
