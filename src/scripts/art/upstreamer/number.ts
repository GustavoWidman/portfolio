/**
 * Numbers as `Intl.NumberFormat` writes them in the two languages of the site. The first
 * formatter of a page takes the browser tens of milliseconds on a slow phone; this takes none.
 */
export function written(value: number, lang: "en" | "pt", decimals: 0 | 1 = 0): string {
  const [group, point] = lang === "pt" ? [".", ","] : [",", "."];
  const all = Math.round(value * 10 ** decimals);
  const tenth = decimals ? `${point}${all % 10}` : "";
  const whole = String(decimals ? Math.floor(all / 10) : all);
  return whole.replace(/\B(?=(\d{3})+$)/g, group) + tenth;
}
