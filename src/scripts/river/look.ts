/**
 * How the water is drawn in a window: how large its characters are and in which colours.
 * Everything that continues the river (the sea at the end of the page) reads it from here.
 */
import { rgb, token } from "../art/ink";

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
