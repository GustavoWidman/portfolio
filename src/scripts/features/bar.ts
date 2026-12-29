/**
 * The bar at the top. The opening of the home page has the window to itself: there the bar waits
 * until the page moves, a pointer comes near the top edge, a finger asks for it (`beckon.ts`), or
 * the keyboard reaches one of its links. The name appears once the large one has scrolled away,
 * and the mark under the links glides to the section being read. On other pages the mark rests
 * under the link that leads to where the page belongs.
 */
import { onPage, currentPage } from "../page";
import { beckon } from "./beckon";
import type { Page } from "../page";

const LINE = 0.4; // the section crossing this height of the window is the one being read
/** Pixels of scrolling that bring the bar in and send it away again. */
const COME = 56;
const GO = 24;
/** Height of the strip at the top edge where a pointer brings it in. */
const NEAR = 76;

export function init(): void {
  const bar = document.querySelector<HTMLElement>("[data-bar]")!;
  const mark = bar.querySelector<HTMLElement>("[data-bar-mark]")!;
  const nav = mark.parentElement!;
  const links = [...bar.querySelectorAll<HTMLAnchorElement>("[data-section]")];
  let sections: { link: HTMLAnchorElement; top: number }[] = [];
  let title = 0; // where the large name ends
  let end = 0; // where the page does
  let page: Page;
  let current: HTMLElement | undefined;
  let hovered = false;
  /** A finger has asked for it, and the page has not moved on since. */
  let called = false;
  /** Where the links began in the window, and the mark among them. */
  let left = 0;
  let at = 0;

  const place = (): void => {
    const shown = current && current.getClientRects().length > 0;
    mark.toggleAttribute("data-on", Boolean(shown));
    if (!shown || !current) return;
    const box = current.getBoundingClientRect();
    left = nav.getBoundingClientRect().left;
    at = box.left - left;
    mark.style.setProperty("--x", `${at}px`);
    mark.style.setProperty("--w", `${box.width}`);
  };
  const choose = (link: HTMLElement | undefined): void => {
    if (link === current) return;
    if (page.kind === "home") {
      current?.removeAttribute("aria-current");
      link?.setAttribute("aria-current", "true");
    }
    current = link;
    place();
  };
  const rest = (): void => {
    const away = bar.hasAttribute("data-rest") ? scrollY < COME : scrollY < GO;
    if (scrollY >= COME) called = false;
    bar.toggleAttribute("data-rest", page.kind === "home" && away && !hovered && !called);
    bar.toggleAttribute("data-away", scrollY > 8);
  };
  const read = (): void => {
    rest();
    if (page.kind !== "home") return;
    bar.toggleAttribute("data-named", scrollY > title - bar.offsetHeight);
    const line = scrollY + innerHeight * LINE;
    let found: HTMLElement | undefined;
    for (const { link, top } of sections) if (top <= line) found = link;
    // The last section may be too short to reach the line.
    if (scrollY + innerHeight >= end - 4) found = sections.at(-1)?.link;
    choose(found);
  };
  const measure = (): void => {
    end = document.documentElement.scrollHeight;
    title = (document.querySelector("h1")?.getBoundingClientRect().bottom ?? 0) + scrollY;
    sections =
      page.kind === "home"
        ? links.flatMap((link) => {
            const section = document.getElementById(link.dataset.section ?? "");
            return section ? [{ link, top: section.getBoundingClientRect().top + scrollY }] : [];
          })
        : [];
    read();
    place();
  };
  const size = new ResizeObserver(measure);
  const finger = {
    away: () => bar.hasAttribute("data-rest"),
    call(here: boolean): void {
      called = here;
      rest();
    },
  };
  const enter = (next: Page): void => {
    page = next;
    called = false;
    size.disconnect();
    size.observe(document.querySelector("main")!);
    size.observe(nav);
    if (page.kind !== "home") {
      bar.setAttribute("data-named", "");
      choose(links.find((link) => link.hasAttribute("aria-current")));
    } else beckon(finger, page.signal);
    measure();
  };
  enter(currentPage());
  onPage(enter);
  document.addEventListener("languagechange", () => {
    // The bar of the other language does not say which section is being read.
    if (page.kind === "home") current?.setAttribute("aria-current", "true");
    // The links begin elsewhere, and the mark glides from where it was in the window.
    mark.style.transition = "none";
    mark.style.setProperty("--x", `${at + left - nav.getBoundingClientRect().left}px`);
    void mark.offsetWidth;
    mark.style.removeProperty("transition");
    place();
  });
  addEventListener("scroll", read, { passive: true });
  addEventListener(
    "pointermove",
    ({ clientY, pointerType }) => {
      const near = pointerType !== "touch" && clientY < NEAR;
      if (near === hovered) return;
      hovered = near;
      rest();
    },
    { passive: true },
  );
  void document.fonts?.ready.then(place);
}
