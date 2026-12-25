/**
 * The bar at the top. On the home page the name appears once the large one has scrolled
 * away, and the mark under the links glides to the section being read. On other pages the
 * mark rests under the current page's link.
 */
const LINE = 0.4; // the section crossing this height of the window is the one being read

export function init(): void {
  const bar = document.querySelector<HTMLElement>("[data-bar]")!;
  const mark = bar.querySelector<HTMLElement>("[data-bar-mark]")!;
  const nav = mark.parentElement!;
  const links = [...bar.querySelectorAll<HTMLAnchorElement>("[data-section]")];
  const home = document.body.dataset.page === "home";
  const title = document.querySelector("h1");
  let current: HTMLElement | undefined;

  const place = (): void => {
    const shown = current && current.getClientRects().length > 0;
    mark.toggleAttribute("data-on", Boolean(shown));
    if (!shown || !current) return;
    const box = current.getBoundingClientRect();
    const from = nav.getBoundingClientRect().left;
    mark.style.setProperty("--x", `${box.left - from}px`);
    mark.style.setProperty("--w", `${box.width}`);
  };
  const choose = (link: HTMLElement | undefined): void => {
    if (link === current) return;
    if (home) {
      current?.removeAttribute("aria-current");
      link?.setAttribute("aria-current", "true");
    }
    current = link;
    place();
  };
  const read = (): void => {
    bar.toggleAttribute("data-away", scrollY > 8);
    if (!home) return;
    bar.toggleAttribute(
      "data-named",
      !title || title.getBoundingClientRect().bottom < bar.offsetHeight,
    );
    const line = innerHeight * LINE;
    let found: HTMLElement | undefined;
    for (const link of links) {
      const section = document.getElementById(link.dataset.section ?? "");
      if (section && section.getBoundingClientRect().top <= line) found = link;
    }
    // The last section may be too short to reach the line.
    if (scrollY + innerHeight >= document.documentElement.scrollHeight - 4) found = links.at(-1);
    choose(found);
  };
  if (!home) {
    bar.setAttribute("data-named", "");
    choose(links.find((link) => link.hasAttribute("aria-current")));
  }
  read();
  addEventListener("scroll", read, { passive: true });
  addEventListener("resize", () => (read(), place()));
  void document.fonts?.ready.then(place);
}
