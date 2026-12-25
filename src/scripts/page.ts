/**
 * The page the visitor is on. Following a link replaces <main> and leaves everything around
 * it standing (`travel/`), so a module is loaded once but may serve many pages. It registers a
 * feature, which starts on every page that has an element for it, and stops all it started
 * when `page.signal` is aborted, which is when the visitor leaves.
 */
export type PageKind = "home" | "blog" | "post" | "not-found";

export interface Page {
  readonly kind: PageKind;
  /** Pass it to every listener, frame and observer that lives outside the page's own elements. */
  readonly signal: AbortSignal;
}

type Start = (found: HTMLElement, page: Page) => void;

interface Feature {
  selector: string;
  start: Start;
}

const features: Feature[] = [];
const watchers = new Set<(page: Page) => void>();
let controller = new AbortController();
let page = read();

function read(): Page {
  return { kind: (document.body.dataset.page ?? "home") as PageKind, signal: controller.signal };
}

function run({ selector, start }: Feature): void {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) return;
  try {
    start(found, page);
  } catch (error) {
    reportError(error); // one broken feature does not take the others with it
  }
}

/** Starts `start` with the first match of `selector`, on this page and on every one after it that has one. */
export function feature(selector: string, start: Start): void {
  const entry = { selector, start };
  features.push(entry);
  run(entry);
}

export function currentPage(): Page {
  return page;
}

/** For what stays from page to page: called when a page has just taken the place of another. */
export function onPage(watcher: (page: Page) => void): void {
  watchers.add(watcher);
}

/** Ends everything that belongs to the page being left. */
export function leavePage(): void {
  controller.abort();
}

/** Starts the page that is in the document now. */
export function openPage(): void {
  controller = new AbortController();
  page = read();
  for (const entry of features) run(entry);
  for (const watcher of watchers) watcher(page);
}
