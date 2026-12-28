/**
 * Language toggle. `a[data-lang-switch]` is a plain `?lang=` link; here a click stores the choice
 * (localStorage and the `portfolio_lang` cookie) and the page changes its words where it stands:
 * the current takes the old ones line by line and leaves the new ones behind it.
 */
import { COOKIE_DOMAINS, LANG_STORAGE_KEY } from "../../lib/config";
import { calm } from "../motion";
import { currentPage, leavePage, openPage } from "../page";
import { announce, revisit, underWay } from "../travel";
import { blocks, rewrite } from "../travel/lines";
import { language, load, readIn, readsIn, takeHead } from "../travel/pages";
import { retell } from "../travel/retell";
import { closest, store } from "../util";
import { jump } from "./scroll";
import type { Block } from "../travel/lines";

/** `;domain=` attribute that shares a cookie between the hosts of the site's domains. */
function cookieDomain(): string {
  const host = location.hostname;
  const domain = COOKIE_DOMAINS.find((d) => host === d || host.endsWith(`.${d}`));
  return domain ? `;domain=${domain}` : "";
}

/** The language in the shared cookie, if any. */
function cookieLanguage(): string | undefined {
  return new RegExp(`(?:^|; )${LANG_STORAGE_KEY}=(en|pt)(?=;|$)`).exec(document.cookie)?.[1];
}

function choose(lang: string): void {
  store(LANG_STORAGE_KEY, lang);
  const domain = cookieDomain();
  // A host-only cookie of the same name would be sent before the shared one and win on
  // the server, so it is removed before the shared cookie is written.
  if (domain) document.cookie = `${LANG_STORAGE_KEY}=;path=/;max-age=0`;
  document.cookie = `${LANG_STORAGE_KEY}=${lang};path=/;max-age=31536000;samesite=lax${domain}`;
  readIn(lang);
}

/** The address of this page in `lang`: without cookies only `?lang` tells the server. */
function address(lang: string): string {
  const url = new URL(location.href);
  if (cookieLanguage() === lang) url.searchParams.delete("lang");
  else url.searchParams.set("lang", lang);
  return url.href;
}

const main = (): HTMLElement => document.querySelector<HTMLElement>("#content")!;

const KINDS = "h1, h2, h3, p, li, figure, table";

/** What there is to read, down to the end of the page. The contents beside a post stay with the window. */
const readable = (): Element[] =>
  [main(), document.querySelector("#contact")!]
    .flatMap((part) => [...part.querySelectorAll(KINDS)])
    .filter((one) => !one.closest(".toc--side"));

/** The first thing being read, how far it is from the top of the window, and which one it is. */
function anchor(): { top: number; element: Element; index: number } | undefined {
  const all = readable();
  const index = all.findIndex((one) => {
    const { top, height } = one.getBoundingClientRect();
    return height > 0 && top > 40;
  });
  // The stage stays with the window while the page moves under it: the project on it is held
  // by the track that the stage runs along.
  const element = all[index]?.closest("[data-stage][data-on]")?.parentElement ?? all[index];
  return element && { element, index, top: element.getBoundingClientRect().top };
}

/** Text that is the same in both languages, in the same place, is left alone. */
function changed(old: Block[], fresh: Block[]): [Block[], Block[]] {
  const at = ({ element, lines: [line] }: Block): string =>
    `${element.textContent}|${Math.round(line!.left)}|${Math.round(line!.top)}`;
  const stays = new Set(old.map(at));
  const both = new Set(fresh.map(at).filter((key) => stays.has(key)));
  for (const block of old) if (both.has(at(block))) block.element.style.visibility = "hidden";
  const differs = (block: Block): boolean => !both.has(at(block));
  return [old.filter(differs), fresh.filter(differs)];
}

let changing = new AbortController();

/** Shows the page in `lang`, starting from the height `from` of the window. */
async function switchLanguage(lang: string, from = 0): Promise<void> {
  choose(lang);
  changing.abort();
  if (revisit()) return;
  const mine = (changing = new AbortController());
  const { signal } = mine;
  const page = currentPage();
  /** A page that was followed in the meantime comes in the new language by itself. */
  const late = (): boolean => signal.aborted || underWay() || page !== currentPage();
  let next: Document;
  try {
    if (page.kind === "not-found") throw new Error("not a page");
    next = await load(new URL(location.href), lang);
  } catch {
    if (late()) return;
    const to = address(lang);
    if (to === location.href) location.reload();
    else location.replace(to);
    return;
  }
  if (late()) return;
  const { scrollY: place } = window;
  const old = main();
  const fresh = next.querySelector<HTMLElement>("#content")!;
  const held = anchor();
  const moves = !calm();

  // The words of before stay on top of the page until the current has taken them.
  const ghost = document.createElement("div");
  ghost.className = "ghost";
  ghost.inert = true;
  ghost.setAttribute("aria-hidden", "true");
  const home = page.kind === "home";
  if (home) {
    if (moves) ghost.append(old.cloneNode(true));
    document.dispatchEvent(new CustomEvent("retell", { detail: fresh }));
    retell(old, fresh, (element) => element.matches("[data-art]"));
  } else {
    leavePage();
    const came = document.adoptNode(fresh);
    old.replaceWith(came);
    ghost.append(old);
  }
  if (moves) document.querySelector(".course")!.append(ghost);
  for (const part of ["[data-bar]", "#contact"])
    retell(document.querySelector(part)!, next.querySelector(part)!);
  takeHead(next);
  history.replaceState(history.state, "", address(lang));

  // What was being read stays where it was.
  const now = home ? held?.element : held && readable()[held.index];
  if (held && now) jump(scrollY + now.getBoundingClientRect().top - held.top);
  if (!home) openPage();
  document.dispatchEvent(new Event("languagechange"));
  announce(next.title);
  if (!moves) return;
  // Gone before another page starts, which would find its features in the copy as well.
  signal.addEventListener("abort", () => ghost.remove(), { once: true });
  currentPage().signal.addEventListener("abort", () => mine.abort(), { once: true, signal });

  ghost.style.top = `${scrollY - place}px`;
  // The pieces of art change their words themselves (`art.ts`).
  const words = (root: HTMLElement): Block[] => blocks(root, "[data-art]");
  const [gone, come] = changed(words(ghost.firstElementChild as HTMLElement), words(main()));
  const shell = ["[data-bar]", "#contact"].flatMap((part) => blocks(document.querySelector(part)!));
  if (!home)
    ghost.animate({ opacity: [1, 0] }, { duration: 420, easing: "ease-in", fill: "forwards" });
  await rewrite(gone, [...come, ...shell], from, signal);
  ghost.remove();
}

export function init(): void {
  readIn(cookieLanguage() ?? language());
  // A page shown again from the back/forward cache was served before a later language choice.
  addEventListener("pageshow", (event) => {
    const chosen = cookieLanguage();
    if (event.persisted && chosen && chosen !== readsIn()) location.reload();
  });
  const link = (event: Event): HTMLAnchorElement | null =>
    closest<HTMLAnchorElement>(event, "a[data-lang-switch]");
  document.addEventListener("click", (event) => {
    const pressed = link(event);
    if (!pressed || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
    event.preventDefault();
    void switchLanguage(pressed.dataset.langSwitch ?? "en", event.detail ? event.clientY : 0);
  });
  // The other language is fetched as soon as the pointer comes to the toggle.
  for (const type of ["pointerover", "touchstart", "focusin"])
    document.addEventListener(
      type,
      (event) => {
        const lang = link(event)?.dataset.langSwitch;
        if (lang) load(new URL(location.href), lang).catch(() => undefined);
      },
      { passive: true },
    );
}
