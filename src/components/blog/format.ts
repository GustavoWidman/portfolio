import { SITE_TIMEZONE } from "../../lib/config";
import { t } from "../../i18n";
import type { Language } from "../../lib/config";

/** `oct 29` / `29 de out.`, in the site timezone. */
export function shortDay(date: Date, lang: Language): string {
  return date
    .toLocaleDateString(t(lang).locale, { month: "short", day: "numeric", timeZone: SITE_TIMEZONE })
    .toLowerCase();
}

/** The calendar year of a date in the site timezone. */
export function yearOf(date: Date): string {
  return date.toLocaleDateString("en-US", { year: "numeric", timeZone: SITE_TIMEZONE });
}
