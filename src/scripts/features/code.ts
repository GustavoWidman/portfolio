/**
 * What is wider than its place in a post: code listings and tables.
 *
 * - `[data-copy-code]` copies the code of its `figure.code-block`, and shows the copied label
 *   with `data-copied` for two seconds.
 * - `[data-wrap-code]` is shown on a listing with a line wider than it, and wraps long lines or
 *   lets them run out to the right. The choice holds for every listing of the site (`head.ts`
 *   sets it before the first paint), except that a drawing only follows its own button.
 * - A box that scrolls sideways takes the focus of the keyboard, and has `data-more` while
 *   something is left to its right.
 */
import { closest, store } from "../util";
import type { Page } from "../page";

const STORAGE_KEY = "wrap";
const root = document.documentElement;

async function copyCode(button: HTMLButtonElement): Promise<void> {
  const code = button.closest(".code-block")?.querySelector("pre")?.textContent ?? "";
  try {
    await navigator.clipboard.writeText(code);
  } catch {
    return;
  }
  if (button.dataset.copied !== undefined) return;
  const label = button.textContent;
  button.textContent = button.dataset.copiedLabel ?? label;
  button.dataset.copied = "";
  setTimeout(() => {
    button.textContent = label;
    delete button.dataset.copied;
  }, 2000);
}

const wraps = (pre: Element): boolean => getComputedStyle(pre).whiteSpace === "pre-wrap";

/** Says whether there is more to the right, and how much, up to what the styles let pale. */
function markMore(box: HTMLElement): void {
  const last = box.querySelector("code, tr > :last-child");
  const margin = last ? parseFloat(getComputedStyle(last).paddingRight) : 0;
  const more = Math.min(72, box.scrollWidth - box.clientWidth - box.scrollLeft - margin);
  box.toggleAttribute("data-more", more > 1);
  if (more > 1) box.style.setProperty("--more", `${Math.round(more)}px`);
}

function measure(box: HTMLElement): void {
  const scrolls = box.scrollWidth > box.clientWidth + 1;
  markMore(box);
  if (scrolls) box.tabIndex = 0;
  else box.removeAttribute("tabindex");
  if (box.matches(".table-wrap")) {
    box.toggleAttribute("data-fits", !scrolls);
    return;
  }
  const button = box.parentElement?.querySelector<HTMLElement>("[data-wrap-code]");
  const code = box.firstElementChild as HTMLElement | null;
  if (!button || !code) return;
  const wrapped = wraps(box);
  const rows = code.offsetHeight / parseFloat(getComputedStyle(box).lineHeight);
  button.hidden = wrapped ? rows < code.childElementCount + 0.5 : !scrolls;
  button.textContent = (wrapped ? button.dataset.unwrapCode : button.dataset.wrapCode) ?? "";
}

/** The button stays where it was pressed, whatever the listings above it come to. */
function toggleWrap(button: HTMLElement, boxes: Iterable<HTMLElement>): void {
  const figure = button.closest<HTMLElement>(".code-block")!;
  const choice = wraps(figure.querySelector("pre")!) ? "off" : "on";
  const before = button.getBoundingClientRect().top;
  if (figure.dataset.flow === "drawing") {
    figure.dataset.wrap = choice;
  } else {
    root.dataset.wrap = choice;
    store(STORAGE_KEY, choice);
  }
  for (const box of boxes) measure(box);
  scrollBy({ top: button.getBoundingClientRect().top - before, behavior: "instant" });
}

export function init(_found: HTMLElement, { signal }: Page): void {
  const boxes = document.querySelectorAll<HTMLElement>(".code-block pre, .table-wrap");
  // Showing a button may resize what is observed, so the measuring waits for the next frame.
  const observer = new ResizeObserver((entries) => {
    requestAnimationFrame(() => {
      for (const entry of entries) measure(entry.target as HTMLElement);
    });
  });
  for (const box of boxes) {
    observer.observe(box);
    box.addEventListener("scroll", () => markMore(box), { passive: true });
  }
  signal.addEventListener("abort", () => observer.disconnect(), { once: true });

  document.addEventListener(
    "click",
    (event) => {
      const copy = closest<HTMLButtonElement>(event, "[data-copy-code]");
      if (copy) void copyCode(copy);
      const wrap = closest<HTMLButtonElement>(event, "[data-wrap-code]");
      if (wrap) toggleWrap(wrap, boxes);
    },
    { signal },
  );
}
