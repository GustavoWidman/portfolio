/**
 * The salmon at sea. The river does not end for it: a lane goes on from the last of its water
 * into the round about the light, and it follows the visitor down that as it does down the river
 * (`swim.ts`). Here is what is no longer led by the page: it swims its round while the visitor is
 * there, goes under and comes up again once by itself and for whoever copies the address, and
 * finds back to the lane when they turn round.
 */
import { clamp, damp, mix, smoothstep } from "../clock";
import { between, LEAD } from "./chain";
import { PATH_STEP } from "./format";
import { Surface } from "./surface";
import { tide } from "./tide";
import type { Light } from "../sea/light";
import type { Chain } from "./chain";
import type { Above } from "./fish";

interface Spot {
  x: number;
  y: number;
}

/** The way out to sea, on the page. */
export interface Passage {
  /** From the end of the river to the round: x, y and the room to each side, as in a path. */
  lane: Float32Array;
  /** The round about the light: the middle, and how far it goes to the side and up and down. */
  round: Spot & { wide: number; high: number };
  /** The way round, clockwise (1) or not (-1). */
  turn: number;
  /** The end of the page, and where the salmon would like to be on its round already. */
  readonly bottom: number;
  readonly likes: number;
  /** Scrolled this far the salmon belongs on its round, and it leaves it above `back`. */
  there: number;
  back: number;
  /** Where the page is at its end. */
  last: number;
}

/**
 * Says how far the page can be scrolled in a window of `screen` pixels. A browser that folds its
 * bars makes the window higher, and the page ends that much sooner.
 */
export function fold(way: Passage, screen: number): void {
  const last = way.bottom - screen;
  way.last = last;
  way.there = Math.min(Math.max(way.likes, last - screen * 0.26), last - 16);
  way.back = way.there - screen * 0.1;
}

/** Half the room there is at sea, and how much of the lane it takes to open. */
const OPEN = 400;
const OPENS = 0.3;
/** Places on the round at which the lane may join it. */
const JOINS = 32;
/** Points a lane is judged by. */
const LOOKS = 24;

/** Speeds at sea, in body lengths per second: at ease, on the way back, and through the surface. */
const EASE = 0.5;
const HASTE = 3.2;
const PLUNGE = 3.6;
/** Seconds it is wholly under. */
const BELOW = 0.12;
/** Seconds on its round, with the page at its end, before it goes under for whoever has come there. */
const GREETS = 0.9;
/** The page is at its end this many pixels before it. */
const NEARLY = 24;
/** How much nearer to the eye it is as it breaks through the surface. */
const NEARER = 0.1;
/** It turns by this much for every body length it swims, at most, and in any case so fast. */
const AGILE = 2.4;
const SLOWLY = 1.5;
/**
 * On its round it steers for the way that runs where its head is, looks this many seconds ahead
 * for its speed, turns back onto it by so much when it is off it, and helps the head along as
 * its middle comes round late.
 */
const QUICK = 0.06;
const FIRM = 1.4;
const LATE = 0.8;

/**
 * Lays the lane from the last points of the river's `path` to the round about the light: the
 * one that bends the least and is no longer than it has to be. `foot` is where the sea begins.
 */
export function passage(
  path: Float32Array,
  { x, y, wide, high }: Light,
  {
    foot,
    tall,
    width,
    screen,
    length,
  }: Record<"foot" | "tall" | "width" | "screen" | "length", number>,
): Passage {
  const round = { x, y: foot + y, wide, high };
  const [x0, y0, half] = path.subarray(-3) as unknown as [number, number, number];
  const before = Math.max(0, path.length - 3 * 7);
  const along = Math.atan2(y0 - path[before + 1]!, x0 - path[before]!);
  /** A curve that leaves the river as it runs and comes to the round as that does. */
  const curve = (join: number, turn: number): ((t: number) => Spot) => {
    const x1 = x + Math.cos(join) * round.wide;
    const y1 = round.y + Math.sin(join) * round.high;
    const ahead = Math.atan2(
      Math.cos(join) * round.high * turn,
      -Math.sin(join) * round.wide * turn,
    );
    const pull = Math.hypot(x1 - x0, y1 - y0) * 1.1;
    return (t) => {
      const a = t * (t - 1) ** 2 * pull;
      const b = t * t * (t - 1) * pull;
      const c = t * t * (3 - 2 * t);
      return {
        x: mix(x0, x1, c) + Math.cos(along) * a + Math.cos(ahead) * b,
        y: mix(y0, y1, c) + Math.sin(along) * a + Math.sin(ahead) * b,
      };
    };
  };
  const cost = (at: (t: number) => Spot): number => {
    let sum = 0;
    let way = along;
    let last = at(0);
    for (let i = 1; i <= LOOKS; i++) {
      const next = at(i / LOOKS);
      const far = Math.hypot(next.x - last.x, next.y - last.y) || 1;
      const to = Math.atan2(next.y - last.y, next.x - last.x);
      const out = Math.max(length * 0.3 - next.x, next.x - width + length * 0.3, 0);
      sum += (between(way, to) ** 2 * length) / far + (far / length) * 0.7 + out / 20;
      way = to;
      last = next;
    }
    return sum;
  };
  let turn = 1;
  let at = curve(0, 1);
  let least = Infinity;
  for (let i = 0; i < JOINS * 2; i++) {
    const way = i < JOINS ? 1 : -1;
    const one = curve(((i % JOINS) / JOINS) * Math.PI * 2, way);
    const is = cost(one);
    if (is < least) [least, at, turn] = [is, one, way];
  }
  const points: number[] = [];
  let last = at(0);
  for (let i = 1, left = PATH_STEP; i <= 2000; i++) {
    const next = at(i / 2000);
    left -= Math.hypot(next.x - last.x, next.y - last.y);
    last = next;
    if (left > 0) continue;
    left += PATH_STEP;
    points.push(next.x, next.y, mix(half, Math.max(half, OPEN), smoothstep(0, OPENS, i / 2000)));
  }
  const way: Passage = {
    lane: new Float32Array(points),
    round,
    turn,
    bottom: foot + tall,
    likes: last.y - screen * 0.7,
    there: 0,
    back: 0,
    last: 0,
  };
  fold(way, screen);
  return way;
}

type Phase = "round" | "home";

export class Voyage {
  /** Where it hangs, on the page. */
  x: number;
  y: number;
  /** How much of it is seen, and how much nearer it is than in the water. */
  light = 1;
  grown = 1;
  effort = 0.5;
  phase: Phase = "round";
  readonly #body: Chain;
  readonly #length: number;
  #way: Passage;
  #speed: number;
  readonly #surface = new Surface();
  /** Seconds it has been under, while it is. */
  #under: number | undefined;
  /** Seconds left until it goes under by itself, once. */
  #greets = GREETS;

  /** It comes to its round at `speed` pixels per second. */
  constructor(body: Chain, length: number, at: Spot, way: Passage, speed: number) {
    this.#body = body;
    this.#length = length;
    this.#way = way;
    this.#speed = speed;
    this.x = at.x;
    this.y = at.y;
  }

  /** The part of it that is above the water, unless that is all of it. */
  get above(): Above | undefined {
    return this.#surface.going && this.#surface.above;
  }

  get #dips(): boolean {
    return this.#surface.going !== undefined || this.#under !== undefined;
  }

  /** The page has another shape: the sea is somewhere else, and the salmon with it. */
  move(way: Passage): void {
    this.x += way.round.x - this.#way.round.x;
    this.y += way.round.y - this.#way.round.y;
    this.#way = way;
    this.#emerge();
  }

  /** Under and up again, a little further on its round. */
  dip(): void {
    if (this.phase !== "round" || this.#dips) return;
    this.#greets = 0;
    this.#pierce("in");
  }

  /** Its nose goes through the surface. */
  #pierce(way: "in" | "out"): void {
    this.#surface.pierce(way);
    const { spine } = this.#body;
    tide.sea?.splash(way, spine[0]!, spine[1]!, Math.sign(Math.cos(this.#body.heading)) || 1);
  }

  #emerge(): void {
    this.#surface.clear();
    this.#under = undefined;
    this.light = this.grown = 1;
  }

  /** One frame, with the page at `top`. Says whether it is still at sea. */
  step(top: number, screen: number, step: number): boolean {
    const length = this.#length;
    const { back, lane, last } = this.#way;
    this.phase = top < back ? "home" : "round";
    if (this.#greets > 0 && top > last - NEARLY) {
      this.#greets -= step;
      if (this.#greets <= 0) this.dip();
    }
    if (this.#dips) this.#pass(step);
    const dips = this.#dips;
    const homeward = this.phase === "home" && !dips;
    const sees = (y: number): boolean => Math.abs(y - top - screen / 2) < screen / 2 + length * 0.6;
    // Nobody sees where it is, nor the end of the lane that it makes for.
    if (homeward && !sees(this.y) && !sees(lane.at(-2)!)) return false;
    const to = homeward ? this.#home(lane) : this.#ahead();
    if (to === undefined) return false;
    const [speed, soon] = dips ? [PLUNGE, 9] : homeward ? [HASTE, 3.5] : [EASE, 3.6];
    this.#speed = damp(this.#speed, length * speed, soon, step);
    const pace = this.#speed / length;
    const { turn } = this.#way;
    this.#body.steer(to, Math.max(SLOWLY, pace * AGILE), turn, step);
    this.x += Math.cos(this.#body.middle) * this.#speed * step;
    this.y += Math.sin(this.#body.middle) * this.#speed * step;
    this.#body.follow(Math.max(1, pace), step);
    this.effort = damp(this.effort, clamp(pace / 3.4, 0.2, 1), 3, step);
    return true;
  }

  /** Through the surface nose first, on under it, and up through it again. */
  #pass(step: number): void {
    const surface = this.#surface;
    if (this.#under !== undefined) {
      this.#under += step;
      if (this.#under < BELOW) return;
      this.#under = undefined;
      this.light = 1;
      this.#pierce("out");
    }
    const dives = surface.going === "in";
    const wholly = surface.pass((this.#speed * step) / this.#length);
    this.grown = dives
      ? 1 - NEARER * smoothstep(0, 1, surface.through)
      : 1 + NEARER * Math.sin(surface.through * Math.PI);
    if (!wholly) return;
    this.#emerge();
    if (dives) this.light = this.#under = 0;
  }

  /** The direction of the round where the head is, and back onto it. */
  #ahead(): number {
    const { turn, round } = this.#way;
    const { x, y, wide, high } = round;
    const [dx, dy] = [(this.x - x) / wide, (this.y - y) / high];
    // The body follows its head: the longer it is for the round, and the faster, the sooner it has to bend.
    const bend = (LEAD * this.#length * 2) / (wide + high);
    const at = Math.atan2(dy, dx) + turn * (bend + (this.#speed / this.#length) * QUICK);
    const along = Math.atan2(Math.cos(at) * high * turn, -Math.sin(at) * wide * turn);
    const to = along + turn * Math.atan((Math.hypot(dx, dy) - 1) * FIRM);
    return to + between(this.#body.middle, to - turn * bend) * LATE;
  }

  /** The way back up the lane, or nothing once it lies in it. */
  #home(lane: Float32Array): number | undefined {
    const length = this.#length;
    let best = Infinity;
    let at = 0;
    for (let i = 0; i < lane.length; i += 3) {
      const off = Math.hypot(lane[i]! - this.x, lane[i + 1]! - this.y);
      if (off < best) [best, at] = [off, i];
    }
    const ahead = Math.max(0, at - Math.ceil((length * 0.8) / PATH_STEP) * 3);
    const to = Math.atan2(lane[ahead + 1]! - this.y, lane[ahead]! - this.x);
    const after = Math.min(lane.length - 3, at + 3);
    const up = Math.atan2(
      lane[Math.max(0, at - 3) + 1]! - lane[after + 1]!,
      lane[Math.max(0, at - 3)]! - lane[after]!,
    );
    if (best < length * 0.14 && Math.abs(between(this.#body.middle, up)) < 0.5) return undefined;
    return to;
  }

  /** How fast it is, in pixels per second. */
  get speed(): number {
    return this.#speed;
  }
}
