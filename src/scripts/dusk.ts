/**
 * The light between two themes. The colour tokens of the page have the values the styles give
 * them on <html>; while the theme changes, <body> carries values of its own that lie between the
 * two. Not <html>: a change there makes Safari work out the styles of the whole page again.
 */
import { mix } from "./clock";

/** What changes with the theme (`global.css`): colours, plain numbers, and the dimming of images. */
const TOKENS =
  "bg bg-sheet bg-code bg-inset hover rule rule-2 fg fg-prose fg-2 fg-3 water water-2 salmon salmon-wash fault t-kw t-ty t-str t-num t-com t-attr tint-l tint-c img-filter"
    .split(" ")
    .map((name) => `--${name}`);
const { body } = document;

/** Every token as numbers, in the order of `TOKENS`. */
export type Light = readonly (readonly number[])[];

let pen: CanvasRenderingContext2D | undefined;

/** `[r, g, b, a]` of any colour, each channel 0 to 255 and the last 0 to 1. */
function channels(color: string): number[] {
  pen ??= document.createElement("canvas").getContext("2d")!;
  pen.fillStyle = color;
  // It gives back "#rrggbb", or "rgba(r, g, b, a)" for one that lets something through.
  const plain = String(pen.fillStyle);
  if (!plain.startsWith("#")) return plain.match(/[\d.]+/g)!.map(Number);
  const n = parseInt(plain.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255, 1];
}

/** The light the page is in now. */
export function lightNow(): Light {
  const now = getComputedStyle(body);
  return TOKENS.map((name) => {
    const value = now.getPropertyValue(name).trim();
    if (name.startsWith("--tint")) return [Number(value)];
    if (name === "--img-filter")
      return value === "none" ? [1, 1] : value.match(/[\d.]+/g)!.map(Number);
    return channels(value);
  });
}

function written(name: string, value: number[]): string {
  if (name.startsWith("--tint")) return String(value[0]);
  if (name === "--img-filter") return `brightness(${value[0]}) contrast(${value[1]})`;
  const [r, g, b] = value.map(Math.round) as [number, number, number];
  if (value[3]! < 1) return `rgb(${r} ${g} ${b} / ${value[3]!.toFixed(3)})`;
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Puts the page in the light `share` of the way from one to the other. */
export function cast(from: Light, to: Light, share: number): void {
  from.forEach((value, i) => {
    const name = TOKENS[i]!;
    const now = value.map((v, k) => mix(v, to[i]![k]!, share));
    body.style.setProperty(name, written(name, now));
  });
}

/** Leaves the page in the light of its theme. */
export function settle(): void {
  for (const name of TOKENS) body.style.removeProperty(name);
}

const PARTS = "main > *, .paper, .prose > *, .foot, [data-panel]";

/**
 * Gives every part of the page that is out of sight the light of its theme for its own, so that
 * a step of the change, which the rest of the page inherits, costs no more than what is seen.
 * To be called while the page is in that light. Returns what gives it back; a page that scrolls
 * far does it, too.
 */
export function shade(): () => void {
  const edge = innerHeight / 2;
  const light = lightNow().map(
    (value, i) => [TOKENS[i]!, written(TOKENS[i]!, [...value])] as const,
  );
  const parts: { part: HTMLElement; color: string }[] = [];
  for (const part of document.querySelectorAll<HTMLElement>(PARTS)) {
    const { top, bottom } = part.getBoundingClientRect();
    const hidden = part.style.clipPath.startsWith("inset(100%");
    if (!hidden && bottom > -edge && top < innerHeight + edge) continue;
    if (parts.some((other) => other.part.contains(part))) continue;
    parts.push({ part, color: getComputedStyle(part).color });
  }
  for (const { part, color } of parts) {
    part.style.color = color;
    for (const [name, value] of light) part.style.setProperty(name, value);
  }
  const shaded = new AbortController();
  const { signal } = shaded;
  const lift = (): void => shaded.abort();
  signal.addEventListener("abort", () => {
    for (const { part } of parts) {
      part.style.removeProperty("color");
      for (const [name] of light) part.style.removeProperty(name);
    }
  });
  const from = scrollY;
  const scrolled = (): void => void (Math.abs(scrollY - from) > edge / 2 && lift());
  addEventListener("scroll", scrolled, { passive: true, signal });
  return lift;
}
