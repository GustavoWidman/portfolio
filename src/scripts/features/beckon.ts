/**
 * How a finger asks for the bar where a page keeps it away at its top: with a tap where the bar
 * would be, or by pulling the page down although it is at its top. A tap anywhere else sends it
 * away again.
 *
 * A pull counts only if it begins at the top, and only once the page has rested there. Somebody
 * who comes up in several swipes often makes one more than it takes, and asks for nothing.
 */
/** Pixels at the top edge where a tap asks for it: the bar and a little more. */
const STRIP = 76;
/** How far a tap may slip, in pixels, and how long it may take. */
const SLIP = 10;
const TAP_MS = 500;
/**
 * Pixels of a pull that asks for it. On iOS the page springs down with the finger, whose place
 * is told on the page, so about half of the way is missing there.
 */
const PULL = CSS.supports("-webkit-touch-callout", "none") ? 28 : 56;
/** How long the page has rested before one. */
const RESTED_MS = 900;

interface Finger {
  x: number;
  y: number;
  since: number;
  /** The page had rested at its top when it came down. */
  rested: boolean;
}

interface Bar {
  away(): boolean;
  call(here: boolean): void;
}

export function beckon(bar: Bar, signal: AbortSignal): void {
  let finger: Finger | undefined;
  let left = -Infinity; // when the page was last seen away from its top
  const top = (): boolean => scrollY <= 1; // less than nothing while Safari lets the page spring
  const on = { passive: true, signal };

  addEventListener(
    "scroll",
    () => {
      if (!top()) left = performance.now();
    },
    on,
  );
  addEventListener(
    "touchstart",
    ({ touches, target }) => {
      const [first] = touches;
      const other =
        touches.length > 1 || (target instanceof Element && target.closest("[data-bar]"));
      finger =
        first && !other
          ? {
              x: first.clientX,
              y: first.clientY,
              since: performance.now(),
              rested: top() && performance.now() - left > RESTED_MS,
            }
          : undefined;
    },
    on,
  );
  addEventListener(
    "touchmove",
    ({ touches: [first] }) => {
      if (!finger?.rested || !first || !top()) return;
      const down = first.clientY - finger.y;
      if (down < PULL || down < Math.abs(first.clientX - finger.x)) return;
      finger = undefined;
      bar.call(true);
    },
    on,
  );
  addEventListener("touchcancel", () => (finger = undefined), on);
  addEventListener(
    "touchend",
    (event) => {
      const last = event.changedTouches[0];
      const from = finger;
      finger = undefined;
      if (!from || !last || performance.now() - from.since > TAP_MS) return;
      if (Math.hypot(last.clientX - from.x, last.clientY - from.y) > SLIP) return;
      const asks = from.y < STRIP && bar.away();
      // The click that follows would press what has just come under the finger.
      if (asks) event.preventDefault();
      bar.call(asks);
    },
    { passive: false, signal },
  );
}
