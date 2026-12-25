/**
 * Moves the line of water at the end of a post: the characters stay in their columns and the
 * swell passes through them. The page carries the line at rest; it moves only on screen and
 * while motion is allowed.
 */
import { onFrame } from "../../scripts/clock";
import { calm, onCalm } from "../../scripts/motion";
import { swell } from "./swell";

/** Redraws per second. */
const RATE = 9;

export function init(): void {
  const element = document.querySelector<HTMLElement>("[data-waterline]");
  if (!element) return;
  const columns = element.textContent?.length ?? 0;
  let seen = false;
  let time = 0;
  let drawn = 0;
  let stop: (() => void) | undefined;
  const sync = (): void => {
    if (!seen || calm()) {
      stop?.();
      stop = undefined;
      return;
    }
    stop ??= onFrame((_, step) => {
      time += step;
      if (time - drawn < 1 / RATE) return;
      drawn = time;
      element.textContent = swell(columns, time);
    });
  };
  new IntersectionObserver(([entry]) => {
    seen = Boolean(entry?.isIntersecting);
    sync();
  }).observe(element);
  onCalm(sync);
}
