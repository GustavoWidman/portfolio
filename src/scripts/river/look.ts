/**
 * How the water is drawn: which characters, how large, in which colours. Everything that
 * continues the river (the sea at the end of the page) reads it from here.
 */
import { rgb, token } from "../art/ink";

/**
 * The characters of the water. Each lies along the current: flat ones where it runs sideways,
 * strokes where it falls. `angle` is the slope the character has by itself, in radians with y
 * down; what is left between it and the current is turned. `size` evens out how long the
 * strokes look next to each other.
 */
export const GLYPHS = [
  { char: "-", angle: 0, size: 1 },
  { char: "~", angle: 0, size: 0.94 },
  { char: "=", angle: 0, size: 0.94 },
  { char: "/", angle: -1.107, size: 0.66 },
  { char: "\\", angle: 1.107, size: 0.66 },
  { char: "|", angle: Math.PI / 2, size: 0.52 },
  { char: "'", angle: Math.PI / 2, size: 1 },
  { char: ".", angle: 0, size: 1 },
] as const;

/** Windows narrower than this get the phone's course and its smaller characters. */
export const NARROW = 900;

export interface Cell {
  /** Font size of the characters, in CSS pixels. */
  font: number;
  /** Distance between two characters along the current. */
  step: number;
  /** Least distance between two lines of water; they open to about twice that. */
  line: number;
}

export function cell(width: number): Cell {
  return width < NARROW ? { font: 13, step: 9, line: 9 } : { font: 15.5, step: 10.8, line: 11.5 };
}

export interface Inks {
  /** The dark of the water and the pale of it, and the one accent, each 0 to 1. */
  deep: [number, number, number];
  pale: [number, number, number];
  salmon: [number, number, number];
}

/** The colours of the current theme. Read again on `themechange`. */
export function inks(): Inks {
  return {
    deep: rgb(token("--water")),
    pale: rgb(token("--water-2")),
    salmon: rgb(token("--salmon")),
  };
}
