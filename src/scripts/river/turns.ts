/** Which of the two canvases of the river goes where, and when (`sheets.ts`). */
import { clamp } from "../clock";

/** Seconds the page is thought ahead, to have a canvas in place where it is going. */
const LOOK = 0.25;
/** One that was in the window this many pixels ago is not moved yet: the page may turn round. */
const SPARE = 60;

/** Where the canvases of the river lie on the page: each is `tall`, and they always touch. */
export class Turns {
  readonly tall: number;
  readonly tops: [number, number];

  constructor(tall: number) {
    this.tall = tall;
    this.tops = [0, tall];
  }

  /**
   * Has both where they are needed for a window of `screen` pixels that is scrolled to `here`
   * and goes on by `pace` pixels per second.
   */
  follow(here: number, screen: number, pace: number): void {
    const { tall, tops } = this;
    const middle = here + screen / 2;
    let on = tops.findIndex((top) => middle >= top && middle < top + tall);
    if (on < 0) {
      // The page has jumped away from both.
      on = 0;
      tops[0] = Math.max(0, Math.round(here - (tall - screen) / 2));
      tops[1] = tops[0] + tall;
    }
    const top = tops[on]!;
    const above = here - top;
    const below = tall - screen - above;
    const off = 1 - on;
    let side = Math.sign(tops[off]! - top);
    const soon = clamp(pace * LOOK, -tall, tall);
    if (above < 0) side = -1;
    else if (below < 0 || top <= 0) side = 1;
    else if (side < 0 ? above > SPARE : below > SPARE) {
      const lean = above - below + soon * 2;
      if (Math.abs(lean) > (tall - screen) * 0.2) side = Math.sign(lean);
    }
    tops[off] = top + tall * side;
  }

  /** The page was moved by `by`, and what is on it with it. */
  move(by: number): void {
    this.tops[0] += by;
    this.tops[1] += by;
  }
}
