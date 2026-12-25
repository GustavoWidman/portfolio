import { SITE_TIMEZONE } from "../../lib/config";
import { t } from "../../i18n";
import type { Language } from "../../lib/config";

/** `october 29` / `29 de outubro`, in the site timezone, for lists already grouped by year. */
export function monthDay(date: Date, lang: Language): string {
  return date
    .toLocaleDateString(t(lang).locale, { month: "long", day: "numeric", timeZone: SITE_TIMEZONE })
    .toLowerCase();
}

/** The calendar year of a date in the site timezone. */
export function yearOf(date: Date): string {
  return date.toLocaleDateString("en-US", { year: "numeric", timeZone: SITE_TIMEZONE });
}
