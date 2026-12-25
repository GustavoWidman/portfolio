/**
 * The change of theme for what is drawn. A canvas cannot blend its colours the way the page
 * does, so its last picture stays above it and fades while the new one comes up from below.
 */
import { calm } from "./motion";

/** How long the light takes to change, for the page and for every picture on it. */
export const DUSK_MS = 620;
const EASING = "cubic-bezier(.45,.05,.35,1)";

export const duskTiming: KeyframeAnimationOptions = { duration: DUSK_MS, easing: EASING };

const PARTS = "main > *, .paper, .prose > *, .foot, [data-panel]";

/**
 * Leaves the parts of the page that are out of sight asleep while the colours change, so that
 * the browser works out the styles of what is seen and nothing else. Returns what wakes them;
 * a page that starts to scroll wakes them too.
 */
export function sleep(): () => void {
  const edge = innerHeight / 2;
  const parts = [...document.querySelectorAll<HTMLElement>(PARTS)]
    .map((part) => ({ part, box: part.getBoundingClientRect() }))
    .filter(
      ({ part, box }) =>
        part.style.clipPath.startsWith("inset(100%") ||
        (box.height && (box.bottom < -edge || box.top > innerHeight + edge)),
    );
  const awake = new AbortController();
  const { signal } = awake;
  signal.addEventListener("abort", () => {
    for (const { part } of parts) {
      part.removeAttribute("data-asleep");
      part.style.removeProperty("--tall");
    }
  });
  const { scrollHeight } = document.documentElement;
  for (const { part, box } of parts) {
    if (!part.matches("[data-panel]")) part.style.setProperty("--tall", `${box.height}px`);
    part.setAttribute("data-asleep", "");
  }
  const wake = (): void => awake.abort();
  // Nothing may move for it.
  if (document.documentElement.scrollHeight !== scrollHeight) wake();
  addEventListener("scroll", wake, { passive: true, signal });
  return wake;
}

/**
 * Lets `change` alter what the canvases show, from the picture they have to the next one.
 * `draw` renders the present picture first: what a WebGL canvas holds is gone after its frame.
 */
export function fadeOver(
  canvases: Iterable<HTMLCanvasElement>,
  draw: () => void,
  change: () => void,
): void {
  const seen = calm() ? [] : [...canvases].filter((one) => one.width && one.offsetParent);
  if (seen.length) draw();
  const ghosts = seen.map((canvas) => {
    const ghost = canvas.cloneNode(false) as HTMLCanvasElement;
    ghost.removeAttribute("id");
    ghost.getContext("2d")!.drawImage(canvas, 0, 0);
    return ghost;
  });
  change();
  seen.forEach((canvas, i) => {
    const ghost = ghosts[i]!;
    const opacity = Number(getComputedStyle(canvas).opacity);
    canvas.after(ghost);
    canvas.animate({ opacity: [0, opacity] }, duskTiming);
    const fade = ghost.animate({ opacity: [opacity, 0] }, duskTiming);
    const end = (): void => {
      ghost.remove();
      ghost.width = 0;
    };
    fade.finished.then(end, end);
  });
}
