/**
 * Smooth scrolling. The wheel and the keys glide (Lenis, driven by the page's own clock); a
 * finger keeps the system's scrolling, which is smooth already. `glide` and `jump` move the
 * window for the rest of the site. Off under reduced motion, where the window only jumps.
 */
import Lenis from "lenis";

import { delay, onFrame } from "../clock";
import { calm, onCalm } from "../motion";

let lenis: Lenis | undefined;

/** Puts the window at a height of the page. */
export function jump(top: number): void {
  lenis?.resize(); // it notices only later that the page has another length
  lenis?.scrollTo(top, { immediate: true, force: true });
  scrollTo({ top, behavior: "instant" });
}

/** Moves the window there. Resolves when it has arrived, or would have if nobody had taken over. */
export async function glide(top: number, ms: number, easing: (t: number) => number): Promise<void> {
  if (!lenis || calm()) {
    jump(top);
    return;
  }
  lenis.resize();
  lenis.scrollTo(top, { duration: ms / 1000, easing, lock: false, force: true });
  await delay(ms + 30);
}

/** Moves the window to a height of the page nearby, at the pace of a gentle push. */
export function nudge(top: number): void {
  void glide(top, 1100, (t) => 1 - (1 - t) ** 4);
}

export function init(): void {
  let stop: (() => void) | undefined;
  const sync = (off: boolean): void => {
    if (off) {
      stop?.();
      stop = undefined;
      lenis?.destroy();
      lenis = undefined;
      return;
    }
    if (lenis) return;
    lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 1, smoothKeyboard: true, autoRaf: false });
    stop = onFrame((time) => lenis?.raf(time * 1000), 0);
  };
  sync(calm());
  onCalm(sync);
}
