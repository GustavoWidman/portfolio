/** Marks the section being read in the contents beside a post. */

/** The heading that last crossed this height of the window opens the section being read. */
const LINE = 0.35;

export function init(): void {
  const links = [...document.querySelectorAll<HTMLAnchorElement>(".toc--side a")];
  const headings = links.map((link) =>
    document.getElementById(decodeURIComponent(link.hash.slice(1))),
  );
  let current: HTMLAnchorElement | undefined;
  const read = (): void => {
    const line = innerHeight * LINE;
    const index = headings.findLastIndex(
      (heading) => heading && heading.getBoundingClientRect().top <= line,
    );
    if (links[index] === current) return;
    current?.removeAttribute("aria-current");
    current = links[index];
    current?.setAttribute("aria-current", "location");
  };
  read();
  addEventListener("scroll", read, { passive: true });
  addEventListener("resize", read);
}
