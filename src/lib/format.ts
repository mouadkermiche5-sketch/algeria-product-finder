const nf = (d: number) => new Intl.NumberFormat("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const dzd = (n: number | null | undefined) => (n == null ? "—" : `${nf(0).format(Math.round(n))} DZD`);
export const usd = (n: number | null | undefined) => (n == null ? "—" : `$${nf(2).format(n)}`);
export const pct = (n: number | null | undefined) => (n == null ? "—" : `${(n * 100).toFixed(1)}%`);
export const num = (n: number | null | undefined, d = 0) => (n == null ? "—" : nf(d).format(n));
export const shortDate = (s: string | Date) => new Date(s).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
