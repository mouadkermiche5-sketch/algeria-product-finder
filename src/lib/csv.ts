export type Cell = string | number | boolean | null | undefined | Date;

/** Neutralise spreadsheet formula injection: text starting with = + - @ tab or CR is prefixed with '. */
function guard(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

export function escapeCsv(v: Cell): string {
  if (v === null || v === undefined) return "";
  let s: string;
  if (typeof v === "number") s = Number.isFinite(v) ? String(v) : "";
  else if (typeof v === "boolean") s = v ? "true" : "false";
  else if (v instanceof Date) s = v.toISOString();
  else s = guard(v);
  return /[",\r\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV with a UTF-8 BOM so Excel opens Arabic text correctly. */
export function toCsv(headers: string[], rows: Cell[][]): string {
  const lines = [headers, ...rows].map((r) => r.map(escapeCsv).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}
