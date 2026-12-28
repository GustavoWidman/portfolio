/** Where the light lies on the water at the end of a page. */
import { NARROW } from "../river/look";

export interface Light {
  /** Its middle, from the top left of the footer, and its radius. */
  x: number;
  y: number;
  r: number;
}

/** The reflection takes the open water above the address, in the last screen of the page. */
export function lightOf(foot: HTMLElement): Light {
  const box = foot.getBoundingClientRect();
  const { width, height } = box;
  const small = width < NARROW;
  // Not `innerHeight`, which changes as a phone's browser folds its bars.
  const screen = Math.min(parseFloat(getComputedStyle(foot).minHeight) || innerHeight, height);
  const top = height - screen + 64;
  const address = foot.querySelector("[data-copy-mail]")!.getBoundingClientRect().top - box.top;
  const room = address - top;
  if (room <= 200) {
    const r = screen * 0.3;
    return { x: width - r * 1.5, y: height - screen * 0.5, r };
  }
  const r = small ? Math.min(width * 0.37, room * 0.4) : Math.min(width * 0.18, room * 0.44);
  return {
    x: small ? width - r * 1.32 : width - Math.max(r * 1.45, width * 0.25),
    y: top + room * (small ? 0.45 : 0.5),
    r,
  };
}
