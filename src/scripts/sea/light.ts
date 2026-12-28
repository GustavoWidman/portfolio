/** Where the light lies on the water at the end of a page, and the salmon's round about it. */
import { clamp } from "../clock";
import { NARROW } from "../river/format";

export interface Light {
  /** Its middle, from the top left of the footer, and its radius. */
  x: number;
  y: number;
  r: number;
  /** How far the round goes to the side of the middle, and up and down. */
  wide: number;
  high: number;
}

/** The open water at the end of a page, from the top left of the footer. */
export interface Open {
  width: number;
  /** Where the bar ends and where the text begins once the page rests there, and the end of the page. */
  top: number;
  text: number;
  bottom: number;
}

/** Height of the bar at the top of the window, with a little water below it. */
const BAR = 60;
/** Below this there is no room for it above the text. */
const LOW = 200;
/** From the middle of the salmon to the sides of the window, and to the bar and the text. */
const SIDE = [32, 46] as const;
const EDGE = [30, 34] as const;
/**
 * From the middle of the salmon to the edge of the light, as a share of the room there is, and
 * the least and the most of it: on the light itself it can hardly be told from it.
 */
const CLEAR = 0.25;
const CLEARS = [40, 58] as const;
/** The salmon cannot turn in less than this to each side, so in the lowest windows it swims behind the text. */
const LEAST = 76;

/** The light is as large as it may be with dark water all round it for the salmon. */
export function layLight({ width, top, text, bottom }: Open): Light {
  const small = width < NARROW;
  const kind = small ? 0 : 1;
  // a phone on its side has the text on the left
  const beside = text - top < LOW && width > bottom - top;
  const low = beside ? bottom : text;
  const high = Math.max((low - top) / 2 - EDGE[kind], LEAST);
  const across = beside ? Infinity : small ? width / 2 - SIDE[0] : Infinity;
  const room = Math.min(high, across);
  const clear = clamp(room * CLEAR, ...CLEARS);
  const r = Math.min(room - clear, width * (small ? 0.37 : 0.18));
  const wide = Math.min(r + clear * 1.6, small && !beside ? across : Infinity);
  const x = small || beside ? wide + SIDE[kind] : Math.max(wide + SIDE[1], width * 0.25);
  return { x: width - x, y: (top + low) / 2, r, wide, high: Math.min(high, r + clear * 1.3) };
}

/** The reflection takes the open water above the address, in the last screen of the page. */
export function lightOf(foot: HTMLElement): Light {
  const box = foot.getBoundingClientRect();
  const { width, height } = box;
  // Not `innerHeight`, which changes as a phone's browser folds its bars.
  const screen = Math.min(parseFloat(getComputedStyle(foot).minHeight) || innerHeight, height);
  // In a wide window the light lies to the right of the title.
  const text = foot.querySelector(width < NARROW ? ".foot__title" : "[data-copy-mail]")!;
  return layLight({
    width,
    top: height - screen + BAR,
    text: text.getBoundingClientRect().top - box.top,
    bottom: height,
  });
}
