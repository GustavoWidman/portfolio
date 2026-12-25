/**
 * The way into the search, on every page: cmd+k, or ctrl+k where there is no cmd; `/` where
 * nothing is being written; `[data-search-open]`; and the field on the blog's first page. The
 * search itself (`index.ts`) and its texts are fetched once one of these is near.
 */
import { feature } from "../page";
import { closest } from "../util";
import type { Page } from "../page";

type Search = typeof import("./index");

const KEPT = "search";
let search: Search | undefined;
let coming: Promise<Search> | undefined;

/** Fetches the search and what it looks through. */
function prepare(): Promise<Search> {
  coming ??= import("./index").then(
    (module) => (search = module),
    (error: unknown) => {
      coming = undefined; // the next try may have a connection
      throw error;
    },
  );
  coming.then(({ texts }) => texts()).catch(() => undefined);
  return coming;
}

/** Somebody may be about to search. */
const near = (): void => void prepare().catch(() => undefined);

/** What was typed last, kept for the visit. */
export function typed(): string {
  try {
    return sessionStorage.getItem(KEPT) ?? "";
  } catch {
    return "";
  }
}

export function keep(query: string): void {
  try {
    sessionStorage.setItem(KEPT, query);
  } catch {
    // Blocked site data: it is typed again.
  }
}

/** A phone shows its keyboard only for a field that is focused during the press; this one waits in its place. */
function holdKeyboard(): () => void {
  if (!matchMedia("(hover: none)").matches) return () => {};
  const field = document.createElement("input");
  field.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px";
  field.setAttribute("aria-hidden", "true");
  document.body.append(field);
  field.focus({ preventScroll: true });
  return () => field.remove();
}

/** Opens the search: in the field of the page if that is in sight, else over the page. */
function openSearch(): void {
  if (search) {
    search.open();
    return;
  }
  const release = holdKeyboard();
  prepare()
    .then(({ open }) => open())
    .catch(() => undefined)
    .finally(release);
}

const writes = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target.matches("input:not([type=range]), textarea, select"));

const APPLE = /mac|iphone|ipad/i.test(navigator.platform);

function field(root: HTMLElement, page: Page): void {
  const input = root.querySelector("input")!;
  root.querySelector("[data-search-key]")!.textContent = APPLE ? "cmd k" : "ctrl k";
  input.value ||= typed();
  for (const type of ["pointerenter", "touchstart", "focusin"])
    root.addEventListener(type, near, { passive: true });
  let started = false;
  const start = (): void => {
    if (started || page.signal.aborted) return;
    started = true;
    search!.mount(root, page);
  };
  if (search) start();
  else
    for (const type of ["focusin", "input"])
      root.addEventListener(type, () => prepare().then(start, () => undefined));
}

export function init(): void {
  document.addEventListener("keydown", (event) => {
    const { key, metaKey, ctrlKey, altKey, shiftKey } = event;
    const bind = (APPLE ? metaKey : ctrlKey) && !altKey && !shiftKey && key.toLowerCase() === "k";
    const slash = key === "/" && !metaKey && !ctrlKey && !altKey && !writes(event.target);
    if (!bind && !slash) return;
    event.preventDefault();
    openSearch();
  });
  document.addEventListener("click", (event) => {
    if (closest(event, "[data-search-open]")) openSearch();
  });
  for (const type of ["pointerover", "touchstart", "focusin"])
    document.addEventListener(
      type,
      (event) => {
        if (closest(event, "[data-search-open]")) near();
      },
      { passive: true },
    );
  feature("[data-search]", field);
}
