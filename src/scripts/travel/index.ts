/**
 * Going somewhere. A place close by is glided to. For one further away the river takes over:
 * the text is washed out and the river goes under in rapids, with the salmon in it, and the new
 * place comes up out of them, whether it is on this page or on another. A page is fetched and takes
 * the place of `<main>`; the bar, the river and the sea stay.
 *
 * Every link keeps working without this script. With motion off, places and pages change at once.
 */
import { delay, onFrame } from "../clock";
import { glide, jump } from "../features/scroll";
import { claimGround } from "../ground";
import { calm } from "../motion";
import { currentPage, leavePage, openPage } from "../page";
import { surge } from "../river/surge";
import { carry, drop, lift } from "./letters";
import { blocks, uncover, washOut, writeIn } from "./lines";
import { load, ready, takeHead } from "./pages";
import { retell } from "./retell";
import type { Letters } from "./letters";
import type { Block } from "./lines";

/** Windows of distance up to which the page is glided over. */
const NEAR = 1.6;
const OUT_MS = 230;
const IN_MS = 620;

const root = document.documentElement;
const main = (): HTMLElement => document.querySelector<HTMLElement>("#content")!;
const foot = (): HTMLElement => document.querySelector<HTMLElement>("#contact")!;

const easeIn = (t: number): number => t * t * t;
const easeOut = (t: number): number => 1 - (1 - t) ** 3.2;
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

interface Entry {
  /** The visitor has been here, so its place is `left` and not the one its address names. */
  seen?: boolean;
  left?: number;
}

const entry = (): Entry => (history.state as Entry | null) ?? {};

/** The last part of an address: on a post, the name the post has everywhere. */
const slugOf = (path: string): string => path.split("/").filter(Boolean).at(-1) ?? "";
/** The page that is shown. The address may be ahead of it, while the visitor goes back. */
let path = location.pathname;
let here = slugOf(path);

let rest = 0;
/** Keeps where the window is in the entry of the history, to come back to, beside what is in `kept`. */
function remember(kept: Entry = {}): void {
  clearTimeout(rest);
  if (location.pathname !== path) return;
  try {
    history.replaceState({ ...kept, seen: true, left: scrollY }, "");
  } catch {
    // Safari allows a hundred of these in half a minute.
  }
}

/**
 * Fades what the visitor is carried away from, or what they come to, from however it shows now.
 * The window stands on the ground of all pages meanwhile, and not on that of a place that cannot
 * be seen.
 */
function fade(to: 0 | 1, ms: number, parts: HTMLElement[]): void {
  claimGround("trip", to ? undefined : "var(--bg)");
  for (const part of parts) {
    const old = part.getAnimations().filter(({ id }) => id === "trip");
    if (to && !old.length) continue;
    const from = Number(getComputedStyle(part).opacity);
    const animation = part.animate(
      { opacity: [from, to] },
      { duration: ms, easing: to ? "ease-out" : "ease-in", fill: "forwards", id: "trip" },
    );
    for (const one of old) one.cancel();
    if (to)
      animation.finished.then(
        () => animation.cancel(),
        () => undefined,
      );
  }
}

let trip = new AbortController();
/** Ends the trip under way, if there is one, and starts another. */
function depart(): AbortSignal {
  trip.abort();
  document.dispatchEvent(new Event("depart"));
  delete root.dataset.travel;
  trip = new AbortController();
  return trip.signal;
}

function arrive(signal: AbortSignal): void {
  if (signal.aborted) return;
  delete root.dataset.travel;
  remember();
}

/** Takes the window to a height of this page. */
export async function travel(top: number): Promise<void> {
  const end = Math.max(0, Math.min(top, root.scrollHeight - innerHeight));
  const signal = depart();
  const parts = [main(), foot()];
  if (calm()) {
    jump(end);
    return;
  }
  const far = Math.abs(end - scrollY) / innerHeight;
  root.dataset.travel = "";
  if (far <= NEAR) {
    surge(0);
    fade(1, 200, parts);
    await glide(end, 480 + 260 * far, easeInOut);
    arrive(signal);
    return;
  }
  const way = end > scrollY ? 1 : -1;
  surge(way);
  fade(0, OUT_MS, parts);
  void glide(scrollY + way * innerHeight * 0.4, OUT_MS + 40, easeIn);
  await delay(OUT_MS);
  if (signal.aborted) return;
  jump(end - way * Math.min(innerHeight * 0.55, Math.abs(end - scrollY) / 2));
  await delay(90); // what is there gets a moment to draw itself
  if (signal.aborted) return;
  surge(0, end);
  fade(1, IN_MS * 0.7, parts);
  await glide(end, IN_MS, easeOut);
  arrive(signal);
}

/** Where a target of a link comes to rest. */
export function placeOf(target: HTMLElement): number {
  // The projects do not sit where they are shown; the stage answers for them.
  const asked = new CustomEvent("whereis", { bubbles: true, cancelable: true, detail: { top: 0 } });
  if (!target.dispatchEvent(asked)) return asked.detail.top;
  // The end of the page is shown whole, down to its last line.
  if (target.id === "contact") return root.scrollHeight - innerHeight;
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  return target.getBoundingClientRect().top + scrollY - margin;
}

/** The keyboard goes on from the target, as it does after a jump by the browser. */
function focus(target: HTMLElement): void {
  if (!target.matches("a[href], button, input, [tabindex]")) {
    target.tabIndex = -1;
    // Not for longer than that: going back, Chrome focuses such a target and scrolls to it.
    target.addEventListener("blur", () => target.removeAttribute("tabindex"), { once: true });
  }
  target.focus({ preventScroll: true });
}

function targetOf(hash: string): HTMLElement | null {
  try {
    return hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
  } catch {
    return null; // not a name
  }
}

/** Goes to the target of `url` on this page, the top without one. */
function toTarget(url: URL): boolean {
  const top = url.hash === "" || url.hash === "#top";
  const target = targetOf(url.hash);
  if (!top && !target) return false;
  remember();
  history.pushState(
    { seen: true },
    "",
    location.pathname + location.search + (top ? "" : url.hash),
  );
  void travel(top ? 0 : placeOf(target!));
  if (target && !top) focus(target);
  return true;
}

/** Tells a screen reader that the page is another one. */
export function announce(title: string): void {
  let status = document.querySelector<HTMLElement>("[data-page-status]");
  if (!status) {
    status = document.createElement("p");
    status.dataset.pageStatus = "";
    status.className = "visually-hidden";
    status.setAttribute("role", "status");
    document.body.append(status);
  }
  status.textContent = title;
}

/** The title of the post `slug`, when it is in the window. */
function titled(slug: string): HTMLElement | undefined {
  if (!slug) return undefined;
  for (const one of main().querySelectorAll<HTMLElement>(`[data-title="${CSS.escape(slug)}"]`)) {
    const { top, bottom } = one.getBoundingClientRect();
    if (bottom > 0 && top < innerHeight) return one;
  }
  return undefined;
}

/** Whether what `element` says is the title, or a part of it. */
function says(element: HTMLElement, title: HTMLElement | undefined): boolean {
  if (!title) return false;
  const whole =
    element.contains(title) && element.textContent?.trim() === title.textContent?.trim();
  return whole || title.contains(element);
}

/** The language the bar offers, which is the one the page is not in. */
const offers = (from: Document): string | undefined =>
  from.querySelector<HTMLElement>("[data-bar] [data-lang-switch]")?.dataset.langSwitch;

/** Where the visitor is going, for as long as the page they leave is still there. */
let going: { url: URL; left: number | undefined } | undefined;

export const underWay = (): boolean => going !== undefined;

/** Starts again for the page that is on its way, if there is one: it comes in the language chosen since. */
export function revisit(): boolean {
  if (!going) return false;
  void visit(going.url, going.left);
  return true;
}

/** The end of the page stays from one to the next, but what of it is in the window goes and comes with them. */
const endInSight = (): boolean => foot().getBoundingClientRect().top < innerHeight;
const texts = (content: HTMLElement): Block[] => [...blocks(content), ...blocks(foot())];

/** Goes to another page of the site, or back to one, where the window was at `left`. */
async function visit(url: URL, left?: number): Promise<void> {
  const still = calm();
  const signal = depart();
  clearTimeout(rest);
  going = { url, left };
  const arriving = load(url).then(async (next) => (await ready(next), next));
  let letters: Letters | undefined;
  let title: HTMLElement | undefined;
  let washed: Block[] = [];
  const wash = new AbortController();
  /** The visitor stays after all: the page gets back what the current has taken. */
  const stay = (): void => {
    going = undefined;
    delete root.dataset.travel;
    surge(0);
    if (letters) drop(letters);
    title?.style.removeProperty("visibility");
    washed.forEach(uncover);
    fade(1, 200, [main(), foot()]);
  };
  signal.addEventListener("abort", stay, { once: true });
  signal.addEventListener("abort", () => wash.abort(), { once: true });
  if (!still) {
    root.dataset.travel = "";
    surge(left === undefined ? 1 : -1);
    const slug = [slugOf(url.pathname), here].find(titled) ?? "";
    title = titled(slug);
    if (title) letters = lift(title, slug);
    washed = texts(main()).filter(({ element }) => !says(element, title));
    void washOut(washed, wash.signal);
    fade(0, OUT_MS, endInSight() ? [main(), foot()] : [main()]);
  }
  let next: Document;
  try {
    [next] = await Promise.all([arriving, still ? undefined : delay(OUT_MS)]);
  } catch {
    if (signal.aborted) return;
    trip.abort();
    // The browser goes there by itself. Going back, it has the address already.
    if (url.href === location.href) location.reload();
    else location.assign(url);
    return;
  }
  if (signal.aborted) return;

  signal.removeEventListener("abort", stay);
  going = undefined;
  // The end of the page is that of the next one too.
  wash.abort();
  washed.forEach(uncover);
  if (left === undefined) history.pushState({ seen: true }, "", url);
  path = url.pathname;
  here = slugOf(path);
  leavePage();
  takeHead(next);
  const spoken = offers(next) !== offers(document);
  for (const part of spoken ? ["[data-bar]", "#contact"] : ["[data-bar]"])
    retell(document.querySelector(part)!, next.querySelector(part)!);
  document.body.dataset.page = next.body.dataset.page;
  const fresh = document.adoptNode(next.querySelector<HTMLElement>("#content")!);
  main().replaceWith(fresh);
  jump(0);
  openPage();
  if (spoken) document.dispatchEvent(new Event("languagechange"));
  const target = left === undefined ? targetOf(url.hash) : null;
  if (target) jump(placeOf(target));
  else if (left !== undefined) jump(left);
  announce(next.title);
  if (target) focus(target);
  else {
    fresh.tabIndex = -1;
    fresh.focus({ preventScroll: true });
  }
  if (still) return;

  surge(0);
  fresh.style.opacity = "0";
  if (endInSight()) fade(0, 0, [foot()]);
  await delay(0); // the new page has been laid out and drawn once
  fresh.style.removeProperty("opacity");
  fade(1, 260, [foot()]);
  if (signal.aborted) {
    if (letters) drop(letters);
    return;
  }
  const there = letters && titled(letters.slug);
  const same = there?.textContent === letters?.text ? there : undefined;
  const text = texts(fresh).filter(({ element }) => !says(element, same));
  fresh.animate({ opacity: [0, 1] }, { duration: 260, easing: "ease-out" });
  if (letters && !same) drop(letters);
  await Promise.all([
    writeIn(text, signal, same ? 0.16 : 0),
    same && carry(letters!, same, signal),
  ]);
  arrive(signal);
}

/** Whether a link leads to a page of this site that can take the place of this one. */
function leads(link: HTMLAnchorElement): boolean {
  return (
    link.origin === location.origin &&
    !link.target &&
    !link.hasAttribute("download") &&
    !link.matches("[data-lang-switch]") &&
    !/\.[a-z0-9]+$/i.test(link.pathname)
  );
}

const linkOf = (event: Event): HTMLAnchorElement | null =>
  event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;

/** Follows an address of the site. */
export function go(url: URL): void {
  if (currentPage().kind === "not-found") {
    location.assign(url);
    return;
  }
  remember();
  void visit(url);
}

/**
 * Holds a page that has just been opened at `place` while it takes its size: the stage makes it
 * longer, and Safari on iOS lays its bars over it, after the browser went to the target of the
 * address. It is over once the visitor does something, or the page has been there for a while.
 */
function hold(place: () => number): void {
  depart();
  const stay = trip;
  onFrame(
    () => {
      const top = place();
      if (Math.abs(top - scrollY) > 1) jump(top);
    },
    0,
    stay.signal,
  );
  const over = (): void => stay.abort();
  addEventListener("load", () => setTimeout(over, 3000), { signal: stay.signal });
  for (const type of ["touchstart", "pointerdown", "wheel", "keydown", "click", "popstate"])
    addEventListener(type, over, { signal: stay.signal, passive: true });
}

export function init(): void {
  // The site puts the window back itself, after a reload too (`layouts/Base.astro`).
  history.scrollRestoration = "manual";
  addEventListener("pagehide", () => remember(entry()));
  const { left } = entry();
  // Safari goes to the target of the address once more when all is loaded.
  const again = (): void => {
    const target = left === undefined ? null : targetOf(location.hash);
    if (target && Math.abs(placeOf(target) - scrollY) < 2) jump(left!);
  };
  addEventListener("load", () => requestAnimationFrame(again), { once: true });
  const end = (): number => root.scrollHeight - innerHeight;
  // Where a `spot` was kept, the stage takes the page back to it.
  if (left !== undefined && !("spot" in entry())) hold(() => Math.min(left, end()));
  else if (left === undefined && targetOf(location.hash) === foot()) hold(end);

  document.addEventListener("click", (event) => {
    const link = linkOf(event);
    if (!link || event.defaultPrevented || event.button) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!leads(link)) return;
    const url = new URL(link.href);
    if (url.pathname === path) {
      if (toTarget(url)) event.preventDefault();
      return;
    }
    if (currentPage().kind === "not-found") return;
    event.preventDefault();
    go(url);
  });

  addEventListener("popstate", () => {
    clearTimeout(rest);
    const { seen, left = 0 } = entry();
    if (location.pathname !== path) void visit(new URL(location.href), left);
    else if (seen) void travel(left); // else the address was changed by hand, and the browser goes there
  });
  addEventListener(
    "scroll",
    () => {
      clearTimeout(rest);
      if (!("travel" in root.dataset)) rest = window.setTimeout(remember, 260);
    },
    { passive: true },
  );

  // A page is fetched as soon as its link is pointed at.
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  if (connection?.saveData || currentPage().kind === "not-found") return;
  const early = (event: Event): void => {
    const link = linkOf(event);
    if (!link || !leads(link) || link.pathname === location.pathname) return;
    load(new URL(link.href))
      .then(ready)
      .catch(() => undefined);
  };
  document.addEventListener("pointerover", early, { passive: true });
  document.addEventListener("touchstart", early, { passive: true });
  document.addEventListener("focusin", early);
}
