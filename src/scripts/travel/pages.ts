/** The next page, fetched and read before it is needed. */

/** How long a fetched page is good for, and how many are kept. */
const FRESH_MS = 60_000;
const KEPT = 10;

interface Fetched {
  at: number;
  page: Promise<Document>;
}

const pages = new Map<string, Fetched>();

/** The page is asked for in a language, so it comes in the one being read even without cookies. */
const key = (url: URL, lang: string): string => `${url.pathname}?lang=${lang}`;

async function fetchPage(url: URL, lang: string): Promise<Document> {
  const response = await fetch(key(url, lang), { headers: { Accept: "text/html" } });
  // The page that says there is none is one as well.
  if (
    !(response.ok || response.status === 404) ||
    !response.headers.get("content-type")?.startsWith("text/html")
  )
    throw new Error(`${url.pathname}: ${response.status}`);
  if (new URL(response.url).pathname !== url.pathname) throw new Error("moved");
  return new DOMParser().parseFromString(await response.text(), "text/html");
}

export const language = (): string => document.documentElement.lang.slice(0, 2);

/**
 * The page at `url`, a copy of its own for every call. `lang` is the language of the site around
 * it; a post that has only one is shown in that one.
 */
export async function load(url: URL, lang = shownIn): Promise<Document> {
  const id = key(url, lang);
  const known = pages.get(id);
  if (known && performance.now() - known.at < FRESH_MS)
    return (await known.page).cloneNode(true) as Document;
  const page = fetchPage(url, lang);
  pages.delete(id);
  pages.set(id, { at: performance.now(), page });
  if (pages.size > KEPT) pages.delete(pages.keys().next().value!);
  page.catch(() => pages.delete(id));
  return (await page).cloneNode(true) as Document;
}

/** The language the visitor reads the site in, which a post may not have. */
let shownIn = language();
export const readsIn = (): string => shownIn;
export function readIn(lang: string): void {
  shownIn = lang;
}

/** The scripts a page asks for by itself, as absolute addresses. */
const scripts = (from: Document): string[] =>
  [...from.querySelectorAll<HTMLScriptElement>("script[type=module][src]")].map(
    (script) => new URL(script.getAttribute("src")!, location.href).href,
  );

const running = new Map<string, Promise<unknown>>(
  scripts(document).map((src) => [src, Promise.resolve()]),
);

/** Loads a script once. One that did not come is asked for again by the next page that needs it. */
function run(src: string): Promise<unknown> {
  const known = running.get(src);
  if (known) return known;
  const coming = import(/* @vite-ignore */ src);
  running.set(src, coming);
  coming.catch(() => running.delete(src));
  return coming;
}

/**
 * Loads what `next` needs and this page did not have. A page that shares no script with this
 * one comes from another build of the site.
 */
export async function ready(next: Document): Promise<void> {
  const wanted = scripts(next);
  if (!wanted.some((src) => running.has(src))) throw new Error("another build");
  await Promise.all(wanted.map(run));
}

/** What the head says about the page, and the styles of its kind. */
export function takeHead(next: Document): void {
  document.title = next.title;
  document.documentElement.lang = next.documentElement.lang;
  const about = `meta[name="description"], meta[name="robots"], link[rel="canonical"], link[rel="alternate"], script[type="application/ld+json"]`;
  for (const old of document.head.querySelectorAll(about)) old.remove();
  document.head.append(...next.head.querySelectorAll(about));
  const style = document.querySelector("style[data-page-style]");
  const css = next.querySelector("style[data-page-style]")?.textContent ?? "";
  if (style && style.textContent !== css) style.textContent = css;
}

/** Puts the content of `next` in the place of that of this page, and runs the scripts in it. */
export function takeMain(next: Document): HTMLElement {
  const fresh = document.adoptNode(next.querySelector<HTMLElement>("#content")!);
  document.querySelector("#content")!.replaceWith(fresh);
  for (const script of fresh.querySelectorAll("script:not([src])")) {
    // One that was fetched with its page never runs. A new one does.
    const again = document.createElement("script");
    again.textContent = script.textContent;
    script.replaceWith(again);
  }
  return fresh;
}
