import { SITE_TIMEZONE } from "../../lib/config";
import { t } from "../../i18n";
import type { Language } from "../../lib/config";

const ISO_DATE = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: SITE_TIMEZONE,
});

/** `2026-10-29`, the calendar date in the site timezone. Listings and post heads use it. */
export function isoDate(date: Date): string {
  return ISO_DATE.format(date);
}

/** `Feb – Oct 2026` / `fev. – out. de 2026`: the months spanned by two dates. */
export function monthRange(from: Date, to: Date, lang: Language): string {
  const format = new Intl.DateTimeFormat(t(lang).locale, {
    year: "numeric",
    month: "short",
    timeZone: SITE_TIMEZONE,
  });
  return format.formatRange(from, to);
}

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
