import { t } from "../i18n";
import type { Language } from "../lib/config";

/** Digits as the language writes them; without `dp` a number keeps its own, at most three. */
export function formatNumber(value: number, lang: Language, dp?: number): string {
  return value.toLocaleString(t(lang).locale, {
    minimumFractionDigits: dp ?? 0,
    maximumFractionDigits: dp ?? 3,
  });
}
