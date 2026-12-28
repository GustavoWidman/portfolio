/**
 * The salmon away from its river. At the end of a page it leaps from the mouth into the sea,
 * swims round the light on the water while the visitor is there, and leaps back up into the
 * river when they turn round. All the way it has the body it has in the river.
 *
 * Everything is seen from above and a little from the side. A leap goes over the water in a
 * straight line at an even pace, and how high the salmon is moves it up the window and brings
 * it nearer to the eye; its shadow stays on the water under it. It begins where the river ends
 * in the window and not on the page, so a visitor who scrolls on meanwhile keeps it in sight.
 */
import { clamp, damp, mix, smoothstep } from "../clock";
import { between, LEAD } from "./chain";
import { tide } from "./tide";
import type { Light } from "../sea/light";
import type { Chain } from "./chain";

interface Spot {
  x: number;
  y: number;
}

/** The way out to sea, on the page. */
export interface Passage {
  /** The last place in the river. */
  from: Spot;
  /** Where it goes in when the page is at its end, and how much higher up it may. */
  to: Spot;
  least: number;
  /** The round it swims there: the middle, and how far it goes to the side and up and down. */
  round: Spot & { wide: number; high: number };
  /** The page is scrolled this far when the salmon leaves, and less than `back` when it returns. */
  leave: number;
  back: number;
  /** Where the page is at its end. */
  last: number;
}

/** How far down the window the salmon goes in, for a visitor who is still on their way. */
const LANDS = 0.8;

/** Seconds a leap takes: at least this long, and longer the further it goes. */
const LEAST = 0.95;
const PER_PIXEL = 0.00055;
/** How high a leap goes on the screen, as a share of its length. */
const RISE = 0.3;
/** The salmon stays this far from the top of the window, where the bar is. */
const CEILING = 104;
/** How much larger the salmon is at the top of a leap. */
const NEARER = 0.24;
/** Speed in the sea, in body lengths per second: at ease, and on the way back. */
const EASE = 0.5;
const HASTE = 3.4;
/** A leap that would end this many windows away from the page is over: the page has jumped. */
const LOST = 2.5;
/** Seconds out of sight after it went in. */
const UNDER = 0.35;

/** Lays the way out from the end of the river to the light. `foot` is where the sea begins. */
export function passage(
  from: Spot,
  { x, y, r }: Light,
  {
    foot,
    tall,
    width,
    screen,
    length,
  }: Record<"foot" | "tall" | "width" | "screen" | "length", number>,
): Passage {
  const way = x + r * 0.3 >= from.x ? 1 : -1;
  const to = { x: clamp(x + way * r * 0.42, width * 0.12, width * 0.88), y: foot + y - r * 0.12 };
  const least = Math.min(to.y, foot + 90);
  const leave = Math.min(least - screen * LANDS, foot + tall - screen - 24);
  return {
    from,
    to,
    least,
    round: {
      x,
      y: foot + y,
      wide: Math.min(r * 1.32, width - x - length * 0.3, x - length * 0.3),
      high: r * 0.78,
    },
    leave,
    back: leave - screen * 0.1,
    last: foot + tall - screen,
  };
}

type Phase = "air" | "under" | "sea" | "turn" | "home";

export class Voyage {
  /** Where it hangs, on the page. */
  x: number;
  y: number;
  /** How much of it is seen, and how much larger it is than in the water. */
  light = 1;
  grown = 1;
  effort = 0.5;
  /** Its shadow, from the body, and how dark. */
  readonly shade = new Float32Array(3);
  /** Where it goes into the water, and the way it goes: what is past that is not seen. */
  surface: readonly [x: number, y: number, dx: number, dy: number] | undefined;
  phase: Phase = "air";
  readonly #body: Chain;
  readonly #length: number;
  #way: Passage;
  /**
   * The leap: where in the window it begins and where on the page it ends, the way between
   * them, how high it goes, how long it takes and how much of that is over.
   */
  #from: Spot = { x: 0, y: 0 };
  #to: Spot = { x: 0, y: 0 };
  #over: Spot = { x: 0, y: 0 };
  #seconds = 1;
  #t = 0;
  #high = 0;
  #homeward = false;
  #splashed = false;
  #speed = 0;
  #since = 0;
  /** The way round the light, clockwise (1) or not (-1). */
  #turn = 1;

  /** The page is scrolled to `top`, and by `flow` pixels per second. */
  constructor(body: Chain, length: number, at: Spot, way: Passage, top: number, flow: number) {
    this.#body = body;
    this.#length = length;
    this.#way = way;
    this.x = at.x;
    this.y = at.y;
    const { from, to, least, last } = way;
    const ahead = Math.min(top + flow * 0.6, last);
    const y = clamp(ahead + innerHeight * LANDS, least, to.y);
    // the nearer it goes in, the less it goes to the side
    this.#leap(
      { x: mix(from.x, to.x, 0.35 + (0.65 * (y - from.y)) / (to.y - from.y)), y },
      top,
      ahead,
    );
  }

  get aloft(): boolean {
    return this.phase === "air";
  }

  /** The page has another shape: the sea is somewhere else, and the salmon with it. */
  move(way: Passage): void {
    const by = way.round.y - this.#way.round.y;
    this.#way = way;
    this.y += by;
    this.#to.y += by;
  }

  /** Over the light to the other side. */
  hop(top: number): void {
    if (this.phase !== "sea" || this.light < 0.6) return;
    const { x, wide } = this.#way.round;
    const way = this.x < x ? 1 : -1;
    this.#leap({ x: x + way * wide * 0.62, y: this.#way.to.y }, top, top, 0.62);
  }

  /** From where it is in a window at `top` to a place on the page, which will be at `ahead` by then. */
  #leap(to: Spot, top: number, ahead: number, rise = RISE): void {
    // one that was left behind comes in over the edge of the window
    const y = Math.max(this.y - top, -this.#length * 0.8);
    this.#from = { x: this.x, y };
    this.#to = { ...to };
    const down = to.y - ahead - y;
    this.#over = { x: to.x - this.x, y: down };
    const far = Math.hypot(to.x - this.x, down);
    this.#seconds = LEAST + far * PER_PIXEL;
    this.#high = far * rise;
    // the top of the curve, in the window
    const peak = (high: number): number =>
      4 * high <= Math.abs(down) ? Math.min(y, y + down) : y - (4 * high - down) ** 2 / (16 * high);
    while (this.#high > 24 && peak(this.#high) < Math.min(CEILING, y, y + down)) this.#high *= 0.92;
    this.#t = 0;
    this.#since = 0;
    this.#splashed = false;
    this.surface = undefined;
    this.phase = "air";
    tide.sea?.splash("out", this.x, this.y, Math.sign(to.x - this.x) || 1);
  }

  /**
   * One frame, with the page at `top`. A leap goes by `even`, the same without the uneven steps
   * a script hears of it in. Says whether it is still away; when not, it is back at the end of
   * the river.
   */
  step(top: number, even: number, screen: number, step: number): boolean {
    if (this.phase === "air") {
      if (Math.abs(this.#to.y - top) > screen * LOST) this.phase = "home";
      else this.#fly(even, step);
    } else if (this.phase === "under") this.#dive(step);
    else this.#swim(top, screen, step);
    return this.phase !== "home";
  }

  #fly(top: number, step: number): void {
    const body = this.#body;
    this.#t = Math.min(1, this.#t + step / this.#seconds);
    const t = this.#t;
    const high = 4 * t * (1 - t);
    this.x = mix(this.#from.x, this.#to.x, t);
    this.y = mix(this.#from.y + top, this.#to.y, t) - high * this.#high;
    const dx = this.#over.x;
    const dy = this.#over.y - 4 * (1 - 2 * t) * this.#high;
    const pace = Math.hypot(dx, dy) / this.#seconds;
    body.steer(Math.atan2(dy, dx), 9, Math.sign(dx) || 1, step);
    body.follow(Math.max(2.6, pace / this.#length), step);
    this.grown = 1 + NEARER * high;
    this.light = 1;
    this.effort = damp(this.effort, 0.3, 5, step);
    this.shade.set([high * 12, high * this.#high + high * 10, 0.75 * smoothstep(0, 0.25, high)]);

    const nose = LEAD * this.#length;
    const [ux, uy] = [Math.cos(body.heading), Math.sin(body.heading)];
    if (!this.#splashed && t > 1 - (nose * 0.8) / (pace * this.#seconds)) {
      this.#splashed = true;
      const [x, y] = [this.x + ux * nose * 0.9, this.y + uy * nose * 0.9];
      if (!this.#homeward) this.surface = [x, y, ux, uy];
      tide.sea?.splash(this.#homeward ? "out" : "in", x, y, Math.sign(dx) || 1);
    }
    if (t < 1) return;
    this.#speed = pace;
    this.grown = 1;
    this.shade.fill(0);
    this.#since = 0;
    this.phase = this.#homeward ? "home" : "under";
  }

  /** On into the deep the way it fell, until the tail is through and the splash is over. */
  #dive(step: number): void {
    const body = this.#body;
    const length = this.#length;
    this.#speed = damp(this.#speed, length * 1.6, 2.4, step);
    this.#go(step);
    const [x, y, dx, dy] = this.surface!;
    const through = (this.x - x) * dx + (this.y - y) * dy > length * (1 - LEAD);
    if (!through) return;
    this.light = 0;
    this.#since += step;
    if (this.#since < UNDER) return;
    // Nobody saw the way it took down there: it comes up on the near side of its round.
    this.surface = undefined;
    const { round } = this.#way;
    const way = dx < 0 ? -1 : 1;
    this.#turn = -way;
    this.x = round.x + way * Math.cos(0.7) * round.wide;
    this.y = round.y + Math.sin(0.7) * round.high;
    body.straighten(this.#ahead());
    this.phase = "sea";
  }

  /** The direction of the next part of the round. */
  #ahead(): number {
    const { x, y, wide, high } = this.#way.round;
    const now = Math.atan2((this.y - y) / high, (this.x - x) / wide);
    const next = now + this.#turn * 0.75;
    return Math.atan2(y + Math.sin(next) * high - this.y, x + Math.cos(next) * wide - this.x);
  }

  #go(step: number): void {
    const { middle } = this.#body;
    this.x += Math.cos(middle) * this.#speed * step;
    this.y += Math.sin(middle) * this.#speed * step;
    this.#body.follow(Math.max(1, this.#speed / this.#length), step);
  }

  #swim(top: number, screen: number, step: number): void {
    const { from, back } = this.#way;
    const length = this.#length;
    this.light = damp(this.light, 1, 3.2, step);
    const returns = top < back;
    if (returns) this.phase = "turn";
    else if (this.phase === "turn") this.phase = "sea";
    if (!returns) {
      this.#speed = damp(this.#speed, length * EASE, 1.6, step);
      this.#body.steer(this.#ahead(), 1.5, this.#turn, step);
      this.#go(step);
      this.effort = damp(this.effort, 0.2, 2, step);
      this.#since = 0;
      return;
    }
    // Up to the river again, with a run, or at once if nobody sees it.
    const seen = this.y - top < screen + length * 0.4;
    if (from.y - top > screen) {
      if (!seen) this.phase = "home";
      return;
    }
    this.#since += step;
    this.#speed = damp(this.#speed, length * HASTE, 4, step);
    this.effort = damp(this.effort, 0.9, 6, step);
    const far = Math.hypot(from.x - this.x, from.y - this.y);
    const to = Math.atan2(from.y - this.y - far, from.x - this.x);
    if (!seen) this.#body.straighten(to);
    this.#body.steer(to, 6.4, this.#turn, step);
    this.#go(step);
    if (seen && Math.abs(between(this.#body.middle, to)) > 0.5 && this.#since < 1) return;
    this.#homeward = true;
    this.#leap(from, top, top);
  }
}
