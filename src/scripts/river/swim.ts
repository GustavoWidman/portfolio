/**
 * How the salmon moves. It lives in the river: a place along its line, a little aside from the
 * middle of the stream, and a body that lies along the bends, all on the page. So wherever it is,
 * it is in the water, however late the script hears of the scroll.
 *
 * It swims the way the visitor goes: down the river as they scroll down, and once they scroll back
 * up it turns round and swims up the river. Every position of the scroll has a place for it on the
 * line, further down the river the further down the page, and it makes for that, always nose first.
 * When its place is behind it, it lets the water carry it until the page brings the two together.
 * Where the window has no place for it, it swims on, out of sight, and it comes in again from
 * behind, as the visitor goes. The end of the river is not its end: a lane goes on into the sea,
 * where the salmon has a round (`voyage.ts`).
 */
import { clamp, damp, mix, smoothstep } from "../clock";
import { between, Chain, LEAD } from "./chain";
import { NODES } from "./fish";
import { PATH_STEP } from "./format";
import { Surface } from "./surface";
import { tide } from "./tide";
import { fold, Voyage } from "./voyage";
import type { Above } from "./fish";
import type { Passage } from "./voyage";

interface Bed {
  /** The work covers the river between these heights of the page, after the first reach. */
  cover?: readonly [number, number];
  width: number;
  height: number;
  screen: number;
  /** The height of the window without the bars of the browser, as far as it is known. */
  tallest?: number;
  /** Where the fish rests before the page scrolls, as a share of the window from its top. */
  opening: number;
  /** Length of the fish. */
  body: number;
  /** The way out to sea, where a page ends in one. */
  passage?: Passage | undefined;
}

/** Pixels of scroll between two entries of the table of places. */
const ROW = 32;
/** The part of the window the fish keeps to while its page scrolls by, from its top. */
const UPPER = 0.26;
const LOWER = 0.76;
/** Height of the bar at the top of the window. */
const BAR = 56;
/** It has a place wherever all of it can be seen: so many pixels from the bar and from the lower edge. */
const CLEAR = 30;
/** Points on each side that even out the line, twice, so that a body can lie along it. */
const EVEN = 4;
/** As long as the sea is not there it waits this far from the end of the river, in body lengths. */
const BRINK = 0.6;
/** Places along the body that are looked at to tell whether any of it is in sight. */
const LOOKS = [-0.36, 0, 0.32, 0.64];
/** It hangs nearer to its nose than to its tail: turned round, it lies in the same place this much further up. */
const ASTERN = 1 - LEAD * 2;
/** How far above and below the window it still counts as seen, as the page may be a little on. */
const UNSURE = 56;
/** It is about to have a place when the page is this share of the window away from one. */
const SOON = 0.4;
/** It starts its way back in from further out: the window may have turned round meanwhile. */
const FAR = 140;

const spot = new Float32Array(5);

/** One line down the page made of the lines of all reaches, and where the visitor's place is on it. */
export class Route {
  readonly width: number;
  readonly screen: number;
  readonly passage: Passage | undefined;
  /** What can be seen of the page at most: more than `screen` once the browser has folded its bars. */
  sight: number;
  /** How far down the window it may be, at least and at most. */
  readonly #highest = BAR + CLEAR;
  readonly #lowest: number;
  readonly #body: number;
  readonly #cover: readonly [number, number] | undefined;
  readonly #points: Float32Array;
  /** First point of every reach, and the end of the last. */
  readonly #starts: number[] = [0];
  readonly #places: Float32Array;
  /** How far up and down the river from there all of it is still well in the window, if it is. */
  readonly #first: Float32Array;
  readonly #last: Float32Array;
  readonly #rests: Uint8Array;
  /** Which points have room for all of a fish that hangs there and looks down the river. */
  readonly #whole: Uint8Array;
  /** The last point it goes to without a sea. */
  readonly #brink: number;
  /** Whether the sea is there. */
  sea = false;

  constructor(
    paths: Float32Array[],
    { cover, width, height, screen, tallest = screen, opening, body, passage }: Bed,
  ) {
    this.width = width;
    this.screen = this.sight = screen;
    this.passage = passage;
    this.fold(tallest);
    this.#lowest = this.sight - CLEAR;
    this.#body = body;
    this.#cover = cover;
    let lines = paths.filter((path) => path.length >= 6);
    // Without any water it keeps out of sight.
    if (!lines.length) lines = [new Float32Array([-body * 3, 0, 9, -body * 3, height, 9])];
    const points = lines.reduce((sum, path) => sum + path.length / 3, 0);
    this.#brink = passage ? points - 1 - Math.ceil((BRINK * body) / PATH_STEP) : Infinity;
    if (passage) lines = [...lines.slice(0, -1), join(lines.at(-1)!, passage.lane)];
    this.#points = new Float32Array(lines.reduce((sum, path) => sum + path.length, 0));
    for (const path of lines) {
      const start = this.#starts.at(-1)!;
      this.#points.set(even(even(path)), start * 3);
      this.#starts.push(start + path.length / 3);
    }
    this.#whole = this.#fits();
    this.#places = this.#lay(passage ? Math.max(height, passage.last) : height, opening);
    this.#first = this.#places.slice();
    this.#last = this.#places.slice();
    this.#rests = new Uint8Array(this.#places.length);
    this.#open();
  }

  /** The browser has folded its bars: the window is `screen` pixels high. */
  fold(screen: number): void {
    this.sight = Math.max(this.sight, screen);
    if (this.passage) fold(this.passage, this.sight);
  }

  /**
   * For every position of the scroll, a point of the line inside the window. As long as it is
   * in the middle part any of them will do, so the fish takes the way through all of them that
   * asks for the least speed: it starts early into a bend and is late out of it.
   */
  #lay(height: number, opening: number): Float32Array {
    const { width, screen, passage } = this;
    const highest = this.#highest / screen;
    const lowest = this.#lowest / screen;
    const p = this.#points;
    const end = this.#starts.at(-1)!;
    const whole = this.#whole;
    const rows = Math.ceil(height / ROW) + 1;
    const low = new Float32Array(rows).fill(-1);
    const high = new Float32Array(rows).fill(-1);
    const edge = this.#cover ? this.#cover[1] + this.#body * 0.7 : -1;
    const second = this.#cover && this.#starts.length > 2 ? this.#starts[1]! : end;
    let past = second; // the first point that is wholly out from under the work
    while (past < end - 1 && p[past * 3 + 1]! < edge) past++;
    for (let k = 0; k < rows; k++) {
      const top = k * ROW;
      if (passage && top >= passage.there) {
        low[k] = high[k] = end - 1;
        continue;
      }
      const opened = smoothstep(0, screen, top);
      const down = mix(opening + 0.04, LOWER, opened);
      // where all of it is in the window, a little higher up or lower down if need be, or else its middle
      for (const [from, to, all] of [
        [UPPER, down, true],
        [highest, down, true],
        [highest, lowest, true],
        [UPPER, down, false],
      ] as const) {
        for (let i = 0; i < end; i++) {
          const x = p[i * 3]!;
          const y = p[i * 3 + 1]! - top;
          if (y < screen * from || y > screen * to) continue;
          if (all ? !whole[i] : x < 0 || x > width) continue;
          if (low[k]! < 0) low[k] = i;
          high[k] = i;
        }
        if (low[k]! >= 0) break;
      }
      // it does not wait half under the edge of the work
      if (this.#cover && low[k]! >= 0 && high[k]! >= second && top + screen > edge) {
        low[k] = Math.max(low[k]!, past);
        high[k] = Math.max(high[k]!, past);
      }
    }
    // The place it has before the page scrolls: at the height it likes, or else in the middle
    // of what there is of the river.
    const nearest = (
      cost: (x: number, y: number, whole: boolean) => number,
    ): [at: number, cost: number] => {
      let best = Infinity;
      let at = 0;
      for (let i = 0; i < end; i++) {
        const x = p[i * 3]!;
        const y = p[i * 3 + 1]!;
        // where none of it is in the window, the nearest to it
        const out = Math.max(-x, x - width, -y, y - screen);
        const off = (out > 0 ? 1e4 + out * 10 : 0) + cost(x, y, whole[i] === 1);
        if (off < best) {
          best = off;
          at = i;
        }
      }
      return [at, best];
    };
    let [first, off] = nearest(
      (x, y, whole) =>
        Math.abs(y - screen * opening) +
        (x < 30 || x > width - 30 ? 240 : 0) +
        (whole ? 0 : screen * 0.12),
    );
    if (off > screen * 0.25) [first] = nearest((x) => Math.abs(x - width / 2));
    low[0] = high[0] = first;
    for (let k = 1; k < rows; k++) {
      if (low[k]! < 0) continue;
      low[k] = Math.max(low[k]!, low[k - 1]!);
      high[k] = Math.max(high[k]!, low[k]!);
    }
    const places = new Float32Array(rows);
    let known = 0;
    for (let k = 0; k < rows; k++) {
      if (low[k]! < 0) continue;
      const here = (low[k]! + high[k]!) / 2;
      const last = places[known]!;
      for (let j = known + 1; j <= k; j++) places[j] = mix(last, here, (j - known) / (k - known));
      places[k] = here;
      known = k;
    }
    places.fill(places[known]!, known);
    // pulled taut between the limits
    for (let n = 0; n < 240; n++) {
      for (let k = 1; k < rows; k++) {
        const free = (places[k - 1]! + places[Math.min(rows - 1, k + 1)]!) / 2;
        const next = places[k]! + (free - places[k]!) * 1.6;
        places[k] = low[k]! < 0 ? clamp(next, 0, end - 1) : clamp(next, low[k]!, high[k]!);
      }
    }
    return places;
  }

  /** Finds the points with room for all of a fish: between the sides of the window, and out from under the work. */
  #fits(): Uint8Array {
    const p = this.#points;
    const whole = new Uint8Array(this.#starts.at(-1)!);
    const second = this.#cover && this.#starts.length > 2 ? this.#starts[1]! : whole.length;
    const nose = Math.round((LEAD * this.#body) / PATH_STEP);
    const tail = Math.round(((1 - LEAD) * this.#body) / PATH_STEP);
    const edge = this.#cover?.[1] ?? 0;
    for (let i = 0; i < whole.length; i++) {
      const [from, to] = [i < second ? 0 : second, i < second ? second : whole.length];
      const [a, b] = [Math.max(from, i - tail), Math.min(to - 1, i + nose)];
      whole[i] = Number(
        [a, i, b].every((k) => p[k * 3]! >= 0 && p[k * 3]! <= this.width) &&
          (i < second || p[a * 3 + 1]! >= edge),
      );
    }
    return whole;
  }

  /** Finds how much of the river around each place has room for all of it in the window, without a gap. */
  #open(): void {
    const { width, screen, passage } = this;
    const p = this.#points;
    const edge = this.#cover ? this.#cover[1] + this.#body * 0.7 : -1;
    let cramped = false;
    for (let k = 0; k < this.#places.length; k++) {
      const top = k * ROW;
      const reach = this.#reach(this.#places[k]!);
      const from = this.#starts[reach]!;
      const to = this.#starts[reach + 1]! - 1;
      // at the end of the page the lane may come to the round close under the bar
      const arrives = passage !== undefined && top >= passage.there;
      const high = Math.max(
        top + (arrives ? BAR : this.#highest),
        reach > 0 && top + screen > edge ? edge : 0,
      );
      const low = top + this.#lowest;
      const open = (i: number): boolean => {
        const y = p[i * 3 + 1]!;
        return this.#whole[i] === 1 && y >= high && y <= low;
      };
      const middle = clamp(Math.round(this.#places[k]!), from, to);
      // before the page scrolls it is there, whatever room it has, and for as long as it has no other
      const x = p[middle * 3]!;
      const y = p[middle * 3 + 1]!;
      const opening: boolean =
        k === 0 || (cramped && x >= 0 && x <= width && y >= high && y <= low);
      cramped = opening && !open(middle);
      if (!open(middle) && !opening) continue;
      this.#rests[k] = 1;
      let first = middle;
      let last = middle;
      while (first > from && open(first - 1)) first--;
      while (last < to && open(last + 1)) last++;
      this.#first[k] = Math.min(first, this.#places[k]!);
      this.#last[k] = Math.max(last, this.#places[k]!);
    }
  }

  #reach(point: number): number {
    let reach = 0;
    while (reach < this.#starts.length - 2 && point >= this.#starts[reach + 1]!) reach++;
    return reach;
  }

  /** The two ends of the reach a place is on, in pixels along the route. */
  ends(s: number): [from: number, to: number] {
    const reach = this.#reach(s / PATH_STEP);
    return [this.#starts[reach]! * PATH_STEP, (this.#starts[reach + 1]! - 1.001) * PATH_STEP];
  }

  /** Where the route ends, in pixels along it. */
  get end(): number {
    return (this.#starts.at(-1)! - 1.001) * PATH_STEP;
  }

  /** Where the fish belongs when the page is scrolled to `top`, in pixels along the route. */
  goal(top: number): number {
    return this.#read(this.#places, top);
  }

  /** How far up the river all of a fish that looks this way is still well in the window, and how far down. */
  least(facing: number, top: number): number {
    return this.#read(this.#first, top) - (facing < 0 ? this.#body * ASTERN : 0);
  }

  most(facing: number, top: number): number {
    return this.#read(this.#last, top) - (facing < 0 ? this.#body * ASTERN : 0);
  }

  /** The place nearest to `s` where it is. */
  keep(s: number, facing: number, top: number): number {
    return clamp(s, this.least(facing, top), this.most(facing, top));
  }

  /** Whether the window has such a place when the page is scrolled to `top`. */
  rests(top: number): boolean {
    const last = this.#rests.length - 1;
    const k = clamp(top / ROW, 0, last) | 0;
    if (!this.#rests[k] || !this.#rests[Math.min(last, k + 1)]) return false;
    if (this.sea || this.#places[Math.min(last, k + 1)]! <= this.#brink) return true;
    const y = this.#points[this.#brink * 3 + 1]! - top;
    return y > this.#highest && y < this.#lowest;
  }

  /** The place near `s` that the window has as soon as the page goes a little further this way. */
  next(s: number, way: number, top: number): number | undefined {
    for (let by = 0; by < this.screen * SOON; by += ROW) {
      const there = top + by * way;
      if (there < 0) return undefined;
      if (!this.rests(there)) continue;
      const place = this.goal(there);
      return Math.abs(place - s) < this.#body * 3 ? place : undefined;
    }
    return undefined;
  }

  /** Whether a fish at `s` that looks this way has room for all of it between the sides. */
  roomy(s: number, facing: number): boolean {
    const at = s + (facing < 0 ? this.#body * ASTERN : 0);
    return this.#whole[clamp(Math.round(at / PATH_STEP), 0, this.#whole.length - 1)] === 1;
  }

  #read(table: Float32Array, top: number): number {
    const last = table.length - 1;
    const k = clamp(top / ROW, 0, last);
    const a = table[k | 0]!;
    const b = table[Math.min(last, (k | 0) + 1)]!;
    const at = this.#reach(a) === this.#reach(b) ? mix(a, b, k % 1) : a;
    return (this.sea ? at : Math.min(at, this.#brink)) * PATH_STEP;
  }

  /**
   * Writes x, y and the direction of the route `along` pixels past `s`, and half the width of
   * the stream. It stays on the reach that `s` is on.
   */
  at(s: number, along: number, out: Float32Array): void {
    const reach = this.#reach(s / PATH_STEP);
    const first = this.#starts[reach]!;
    const last = this.#starts[reach + 1]! - 1;
    const wanted = (s + along) / PATH_STEP;
    const u = clamp(wanted, first, last - 0.001);
    const i = u | 0;
    const f = u - i;
    const p = this.#points;
    const a = Math.max(first, i - 1) * 3;
    const b = i * 3;
    const c = b + 3;
    const d = Math.min(last, i + 2) * 3;
    const tx = mix(p[c]! - p[a]!, p[d]! - p[b]!, f);
    const ty = mix(p[c + 1]! - p[a + 1]!, p[d + 1]! - p[b + 1]!, f);
    const l = Math.hypot(tx, ty) || 1;
    // past its ends the line goes straight on
    const over = (wanted - u) * PATH_STEP;
    out[0] = mix(p[b]!, p[c]!, f) + (tx / l) * over;
    out[1] = mix(p[b + 1]!, p[c + 1]!, f) + (ty / l) * over;
    out[2] = tx / l;
    out[3] = ty / l;
    out[4] = mix(p[b + 2]!, p[c + 2]!, f);
  }

  /** Whether any of a body that lies at `s` and looks this way is in the window. */
  shows(s: number, facing: number, top: number, unsure = UNSURE): boolean {
    const { width, sight } = this;
    const cover = this.#cover;
    const spare = this.#body * 0.12;
    return LOOKS.some((share) => {
      this.at(s, -share * this.#body * facing, spot);
      const x = spot[0]!;
      const y = spot[1]!;
      if (cover && y > cover[0] + spare && y < cover[1] - spare) return false;
      return x > -spare && x < width + spare && y > top - unsure && y < top + sight + unsure;
    });
  }
}

/** One line after another. */
function join(from: Float32Array, to: Float32Array): Float32Array {
  const all = new Float32Array(from.length + to.length);
  all.set(from);
  all.set(to, from.length);
  return all;
}

/** Evens out x and y of a line of points. */
function even(path: Float32Array): Float32Array {
  const out = path.slice();
  const last = path.length / 3 - 1;
  for (let i = 1; i < last; i++) {
    const reach = Math.min(EVEN, i, last - i);
    for (const axis of [0, 1]) {
      let sum = 0;
      for (let d = -reach; d <= reach; d++) sum += path[(i + d) * 3 + axis]!;
      out[i * 3 + axis] = sum / (reach * 2 + 1);
    }
  }
  return out;
}

/** The rapids the visitor is carried away in: the way they run, how much of them shows, and where. */
export interface Rapids {
  way: number;
  on: boolean;
  alpha: number;
  x: number;
}

export interface Water {
  time: number;
  step: number;
  top: number;
  /** The hand near the water, if any. */
  hand?: { x: number; y: number } | undefined;
  rapids?: Rapids;
}

/** Its best speed through the water in body lengths per second, and how soon it gets there. */
const SPEED = 11;
const PUSH = 46;
/** Seconds until most of a change of its speed is made. */
const SLOW = 1 / 13;
/** Seconds until most of a move of the page has reached it. */
const NOTICE = 0.2;
/** The visitor has turned round when they have come back this far, as a share of the window. */
const BACK = 0.08;
/** The page is at rest once it has been slower than this, in body lengths per second, for so long. */
const REST = 0.3;
const RESTED = 0.15;
/**
 * It does not come in when the page is going past its place, and will have none in so many seconds.
 * Out of sight it stays where it was left for so long.
 */
const LASTS = 0.3;
const STAYS = 0.5;
/** On its way out of the window, or back into its room, it goes at least so fast, in body lengths per second. */
const HASTE = 3;
/**
 * It turns round in a hairpin. The head bends back along the body, and every part behind it goes
 * the way of the one before it, round the same bend. The bend is so long, in body lengths, and
 * the fish goes through it so fast, in body lengths per second, and at least so fast out of it.
 */
const HAIRPIN = 0.58;
const BURST = 5;
const LEAVES = 2.8;
/** It turns no nearer to the side of the window than this. */
const SIDE = 12;
/** Laid into another stream its head comes round so fast, in radians per second, and the body after it. */
const AGILE = 11;
const SUPPLE = 2.4;
/** How far it has to lie in the stream again before it turns. */
const SETTLED = 0.6;
/** A way out of the window is near within so many body lengths. */
const NEAR = 4;
/** One it has to turn round for seems so much further. */
const TURNED = 2;
/** Through the surface it goes at least so fast, in body lengths per second. */
const PLUNGE = 2.6;
/** It does not come back for a page that goes faster than this share of its best speed. */
const CALLED = 0.8;
/** Swimming in, it is cut by the side of the window for this much of its way at most, in body lengths. */
const CUT = 2.2;
/** The longest step it is moved by at once. */
const SLICE = 1 / 110;

const here = new Float32Array(5);
const part = new Float32Array(5);

/** For every step through the hairpin: how far round it is, and how far ahead and aside, in body lengths. */
const STEPS = 48;
const round = new Float32Array(STEPS + 1);
const ahead = new Float32Array(STEPS + 1);
const aside = new Float32Array(STEPS + 1);
const turned = (way: number): number => Math.PI * mix(way, smoothstep(0, 1, way), 0.55);
for (let k = 0; k < STEPS; k++) {
  const middle = turned((k + 0.5) / STEPS);
  round[k + 1] = turned((k + 1) / STEPS);
  ahead[k + 1] = ahead[k]! + (Math.cos(middle) * HAIRPIN) / STEPS;
  aside[k + 1] = aside[k]! + (Math.sin(middle) * HAIRPIN) / STEPS;
}
const WIDE = aside[STEPS]!;

/** What a table says `gone` body lengths into the hairpin. Before it the way is straight, and behind it too. */
function bent(table: Float32Array, gone: number): number {
  const k = clamp((gone / HAIRPIN) * STEPS, 0, STEPS);
  const i = Math.min(STEPS - 1, k | 0);
  return mix(table[i]!, table[i + 1]!, k - i);
}
const reaches = (gone: number): number =>
  bent(ahead, gone) + Math.min(gone, 0) - Math.max(0, gone - HAIRPIN);

export class Swimmer {
  readonly length: number;
  effort = 0.2;
  /** 1 in open water, less where the stream is thin. */
  room = 1;
  /** How much of it is seen: nothing while it waits, and less as the rapids let go of it. */
  light = 1;
  /** Turned by half a circle every stroke of the tail. */
  beat = 0;
  readonly #body = new Chain();
  #route: Route | undefined;
  /** Its place along the route and its speed there. */
  #s = 0;
  #v = 0;
  /** Aside from the middle of the stream. */
  #n = 0;
  #nv = 0;
  /** Down the river (1) or up (-1): the way it is to swim, and how far the page has gone that way. */
  #way = 1;
  #mark = 0;
  /** The way it looks, and how firmly it lies in the stream. */
  #facing = 1;
  #grip = 1;
  /** Turning round: how far its nose is into the hairpin, in body lengths, and how fast it goes through it. */
  #turning = false;
  #gone = 0;
  #pace = 0;
  /** Where on the line the hairpin begins, by which side it goes, and how far aside that began and will be moved. */
  #bend = 0;
  #side = 1;
  #began = 0;
  #moves = 0;
  /** What its body was off the line as it began. */
  readonly #slack = new Float64Array(NODES - 1);
  /** Out of the river: in the rapids, or on its way under because the river itself is another. */
  #adrift = false;
  /** Where it hangs on the page. */
  #x = 0;
  #y = 0;
  /** Where it goes under or comes up in the river. */
  readonly #surface = new Surface();
  /** For how long nobody has seen it, whether it waits out of sight for a way back in, and is still where it was seen. */
  #hidden = 0;
  #waits = false;
  #stays = false;
  /** What is left of a small step from one river to the next. */
  #offX = 0;
  #offY = 0;
  /** The scroll without its unevenness, its speed, and as much of it as the fish has noticed. */
  #top = 0;
  #flow = 0;
  #noticed = 0;
  /** For how long the page has been slow. */
  #slow = 0;
  /** The scroll of the last frame. */
  #page = 0;
  #dash = 0;
  #startled = false;
  /** On its round at sea, or on the way back from there. */
  #away: Voyage | undefined;
  /** How far it went when it was startled, and where the page was. */
  #flight = 0;
  #flightTop = 0;

  constructor(length: number) {
    this.length = length;
  }

  /** The spine as drawn, nose first, on the page. */
  get spine(): Float32Array {
    return this.#body.spine;
  }

  /** What it does at sea, while the page does not lead it. */
  get away(): Voyage | undefined {
    return this.#away;
  }

  /** The part of it that is above the water, unless that is all of it. */
  get above(): Above | undefined {
    if (this.#away) return this.#away.above;
    return this.#surface.going && this.#surface.above;
  }

  /** Puts the fish at rest where the visitor is. */
  place(route: Route, top: number): void {
    this.#route = route;
    this.#away = undefined;
    this.#top = this.#noticed = this.#page = top;
    this.#flow = this.#flight = this.#dash = 0;
    this.#startled = false;
    this.#head(1, top);
    route.sea ||= tide.sea?.ready() === true;
    this.#lie(route, route.goal(top), 1);
    this.#waits = !route.rests(top);
    this.#hang();
  }

  /** Whether the page is at rest. */
  get #still(): boolean {
    return this.#slow > RESTED;
  }

  /** From here on it swims this way, until the visitor goes the other. */
  #head(way: number, page: number): void {
    this.#way = way;
    this.#mark = page;
  }

  /** Lays it into the stream at `s`, at rest. */
  #lie(route: Route, s: number, facing: number): void {
    const { way } = this.#body;
    this.#s = s;
    this.#facing = facing;
    this.#v = this.#n = this.#nv = this.#offX = this.#offY = 0;
    this.#adrift = this.#turning = this.#waits = this.#stays = false;
    this.#surface.clear();
    this.#grip = this.light = 1;
    route.at(s, 0, here);
    this.#body.straighten(Math.atan2(here[3]! * facing, here[2]! * facing));
    for (let i = 0; i < NODES - 1; i++) way[i] = way[i]! + between(way[i]!, this.#lies(route, i));
    this.#seat(route);
  }

  /** The direction of the stream at a part of the body, the way the fish looks. */
  #lies(route: Route, i: number): number {
    const { length } = this;
    route.at(this.#s, (LEAD - (i + 0.5) / (NODES - 1)) * length * this.#facing, part);
    return Math.atan2(part[3]! * this.#facing, part[2]! * this.#facing);
  }

  /** Takes its place on the page from its place in the river. */
  #seat(route: Route): void {
    route.at(this.#s, 0, here);
    this.#x = here[0]! - here[3]! * this.#n + this.#offX;
    this.#y = here[1]! + here[2]! * this.#n + this.#offY;
    this.room = clamp(here[4]! / 90, 0.15, 1);
  }

  #hang(): void {
    const { length } = this;
    this.#body.hang(this.#x, this.#y, length);
    // the tail steers while it turns
    const bends = this.#turning
      ? 0.7 * Math.sin((Math.PI * this.#gone) / (1 + HAIRPIN))
      : 0.55 * smoothstep(1.5, 5, Math.abs(this.#body.spin));
    const beating = this.effort * (1 - bends);
    this.#body.stroke(length, beating, this.beat);
  }

  /** Nearest distance from the body to a point. */
  distance(x: number, y: number): number {
    const { spine } = this;
    let best = Infinity;
    for (let i = 0; i < NODES; i++) {
      best = Math.min(best, Math.hypot(spine[i * 2]! - x, spine[i * 2 + 1]! - y));
    }
    return best;
  }

  /** Off it goes, the way it is heading, and waits there. At sea it goes under. */
  dart(): void {
    if (this.#away) {
      this.dip();
      return;
    }
    this.#dash = 1;
    this.#startled = true;
  }

  /** Under and up again, if it is at sea. */
  dip(): void {
    this.#away?.dip();
  }

  swim(route: Route, water: Water): void {
    const { step, top: page, rapids } = water;
    if (!this.#route) this.place(route, page);
    if (step <= 0) return;
    this.#track(Math.max(0, page), route.screen, step);
    this.#heed(Math.max(0, page), route.screen);
    if (route !== this.#route) this.#change(route);
    if (rapids?.on && !this.#adrift) {
      const seen = this.#away
        ? this.#away.y - page < route.sight
        : !this.#waits && route.shows(this.#s, this.#facing, page);
      this.#away = undefined;
      this.#waits = false;
      // One that is out of sight comes from behind.
      if (!seen) {
        this.#x = rapids.x;
        this.#y = page + (rapids.way > 0 ? -this.length : route.sight + this.length);
        this.#body.straighten((Math.PI / 2) * rapids.way);
      }
      this.#adrift = true;
      this.#surface.clear();
    }
    if (this.#away) this.#roam(this.#away, route, water);
    else if (this.#adrift) this.#drift(route, water);
    else this.#hold(route, water);
    this.beat += step * (2.3 + 17 * this.effort);
    this.#page = page;
    this.#hang();
  }

  /** Another river, for a page that was moved by `by` together with the fish. */
  carry(route: Route, by: number): void {
    if (!this.#route) return;
    this.#change(route, by);
    this.#hang();
  }

  /** At sea, on its own. */
  #roam(away: Voyage, route: Route, { step, top: page }: Water): void {
    const roams = away.step(page, route.sight, step);
    this.#x = away.x;
    this.#y = away.y;
    this.effort = away.effort;
    this.light = away.light;
    if (roams) return;
    this.#away = undefined;
    this.#head(-1, page);
    const at = this.#near(route, route.end, this.length * 0.3);
    if (at === undefined) {
      this.#lie(route, route.end, -1);
      this.#waits = true;
      return;
    }
    const { way } = this.#body;
    const shape = way.slice();
    this.#lie(route, at, -1);
    way.set(shape);
    this.#join(route, away.x, away.y);
    this.#v = -away.speed;
  }

  /** The place on the route nearest to where the fish is, if there is one within `best` of it. */
  #near(route: Route, goal: number, best: number): number | undefined {
    let at: number | undefined;
    const far = this.length * 5;
    for (let by = -far; by < far; by += PATH_STEP) {
      route.at(goal, by, part);
      const off = Math.hypot(part[0]! - this.#x, part[1]! - this.#y);
      if (off < best) {
        best = off;
        at = clamp(goal + by, ...route.ends(goal));
      }
    }
    return at;
  }

  /** Goes on along the route from a point beside its place there. */
  #join(route: Route, x: number, y: number): void {
    route.at(this.#s, 0, here);
    this.#began -= this.#n;
    this.#n = this.#nv = 0;
    this.#offX = x - here[0]!;
    this.#offY = y - here[1]!;
    this.#grip = Math.min(this.#grip, 0.2);
    this.#seat(route);
  }

  /** Another river: it goes on in it if that runs where the fish is, and under if not. */
  #change(route: Route, by = 0): void {
    this.#top += by;
    this.#noticed += by;
    this.#mark += by;
    this.#page += by;
    this.#y += by;
    const old = this.#route!;
    route.sea ||= old.sea;
    if (this.#away) {
      this.#route = route;
      if (route.passage) {
        this.#away.move(route.passage);
        this.#x = this.#away.x;
        this.#y = this.#away.y;
        return;
      }
      this.#away = undefined;
      this.#lie(route, route.goal(this.#top), 1);
      this.#waits = true;
      return;
    }
    const seen =
      this.#adrift || (!this.#waits && old.shows(this.#s, this.#facing, this.#page - by));
    this.#route = route;
    this.#flight = 0;
    if (this.#adrift) return;
    if (!seen) {
      this.#lie(route, route.goal(this.#top), 1);
      this.#waits = true;
      return;
    }
    const at = this.#near(route, route.goal(this.#top), this.length * 0.8);
    if (at === undefined) {
      this.#adrift = true;
      return;
    }
    this.#bend += at - this.#s;
    this.#s = at;
    this.#join(route, this.#x, this.#y);
  }

  /** In the rapids, down or up the window with them. It goes under when they run out. */
  #drift(route: Route, { time, step, top: page, rapids }: Water): void {
    const { length } = this;
    const body = this.#body;
    const carried = rapids !== undefined && (rapids.on || rapids.alpha > 0.3);
    // the rapids run in the window, wherever the page goes meanwhile
    if (carried) this.#y += page - this.#page;
    if (carried && rapids.on) {
      const x = rapids.x + Math.sin(time * 1.9) * length * 0.1;
      const y = page + route.screen * (0.5 + 0.04 * Math.sin(time * 1.3));
      const pace = length * 3.4 * step;
      this.#x += clamp((x - this.#x) * 5 * step, -pace, pace);
      this.#y += clamp((y - this.#y) * 4 * step, -pace, pace);
      const lean = clamp((this.#x - x) / length, -0.5, 0.5) + Math.cos(time * 1.9) * -0.12;
      body.steer((Math.PI / 2 + lean) * rapids.way, 5.4, this.#n > 0 ? -1 : 1, step);
      body.follow(3.6, step);
      this.effort = damp(this.effort, 0.95, 6, step);
    } else {
      this.#x += Math.cos(body.middle) * length * 0.8 * step;
      this.#y += Math.sin(body.middle) * length * 0.8 * step;
    }
    this.light = damp(this.light, rapids?.on ? 1 : 0, rapids?.on ? 14 : 11, step);
    if (carried || this.light > 0.03) return;
    this.#top = this.#noticed = Math.max(0, page);
    this.#head(1, this.#top);
    this.#lie(route, route.ends(route.goal(this.#top))[0], 1);
    this.#waits = true;
  }

  /**
   * Comes back into the window: from beyond its edge along the river, the way the visitor goes, or
   * from the side it was left on if the page rests and that way is as good. Where the river runs
   * along the edge, or begins in the window, it comes up through the surface. The mark that
   * follows the page may be ahead of it, and what is beyond the one can be in sight on the other.
   */
  #enter(route: Route, top: number, page: number): void {
    const { length } = this;
    const goes = !this.#still;
    const before = goes ? this.#way : route.goal(this.#noticed) < this.#s ? -1 : 1;
    let least = length * CUT;
    let at: number | undefined;
    let facing = before;
    for (const way of goes ? [before] : [before, -before]) {
      const goal = route.keep(route.goal(this.#noticed), way, top);
      const [from, to] = route.ends(goal);
      let s = goal;
      let cut = way === before ? 0 : length * 0.6;
      while (
        (route.shows(s, way, top, FAR) || route.shows(s, way, page, FAR)) &&
        s > from &&
        s < to
      ) {
        s -= way * PATH_STEP;
        if (!route.roomy(s, way)) cut += PATH_STEP;
      }
      if (s <= from || s >= to || cut >= least) continue;
      [least, at, facing] = [cut, s, way];
    }
    if (at === undefined) {
      const goal = route.keep(route.goal(this.#noticed), before, top);
      this.#lie(route, clamp(goal - before * length * 0.5, ...route.ends(goal)), before);
      this.#head(before, page);
      this.#surface.pierce("out");
      this.#v = before * length * PLUNGE;
      return;
    }
    this.#lie(route, at, facing);
    this.#head(facing, page);
    this.#v = facing * length * SPEED * 0.5;
    this.#hidden = -0.3; // until it is in sight
  }

  /** The nearest place this way along the river where nobody sees it, if there is one near. */
  #out(route: Route, way: number, top: number, page: number): number | undefined {
    const [from, to] = route.ends(this.#s);
    for (let by = 0; by < this.length * NEAR; by += PATH_STEP) {
      const s = this.#s + by * way;
      if (s < from || s > to) return undefined;
      if (!route.shows(s, way, top) && !route.shows(s, way, page))
        return s + way * this.length * 0.5;
    }
    return undefined;
  }

  /** Whether it is out of sight, and stays there for this frame. */
  #unseen(route: Route, step: number, top: number, page: number): boolean {
    const { length } = this;
    const shows = route.shows(this.#s, this.#facing, page);
    if (!this.#waits) {
      this.#hidden = shows ? 0 : this.#hidden + step;
      this.#waits = this.#stays = this.#hidden > 0.12;
      if (!this.#waits) return false;
      this.#surface.clear();
    }
    const lasts = route.rests(top) && route.rests(page) && route.rests(top + this.#flow * LASTS);
    const roomy = route.roomy(this.#s, this.#facing);
    if (this.#stays && shows && roomy) this.#waits = false;
    else if (lasts && Math.abs(this.#flow) < length * SPEED * CALLED) this.#enter(route, top, page);
    this.#hidden = this.#waits ? this.#hidden + step : Math.min(0, this.#hidden);
    this.#stays &&= this.#hidden < STAYS;
    // it is there when the window comes back to it, before the script hears of that
    this.light = !this.#waits || (this.#stays && roomy) ? 1 : 0;
    if (this.#waits) this.effort = damp(this.effort, 0.2, 3, step);
    return this.#waits;
  }

  /**
   * Where it swims while the window has no place for all of it: on, to the place the page is about
   * to bring, or out of sight. If that place is behind it, it waits for it, unless the side of the
   * window cuts it. A page that rests has it leave by the nearer way.
   */
  #leave(route: Route, top: number, page: number): number {
    const { length } = this;
    const still = this.#still;
    const roomy = route.roomy(this.#s, this.#facing);
    const next = route.next(this.#s, this.#way, top);
    if (next !== undefined && !still) {
      if ((next - this.#s) * this.#way > 0) return next;
      if (roomy) return this.#s;
    }
    const out = this.#out(route, this.#way, top, page);
    if (next !== undefined && still) {
      const other = this.#out(route, -this.#way, top, page);
      const more = length * TURNED;
      if (
        other !== undefined &&
        Math.abs(other - this.#s) + more < Math.abs((out ?? Infinity) - this.#s)
      ) {
        this.#head(-this.#way, page);
        return other;
      }
    }
    if (out !== undefined) return out;
    // too far: it goes under when the page stops or the side of the window cuts it
    if (still || !roomy) this.#surface.pierce("in");
    return this.#s + length * this.#way;
  }

  /** In the river. */
  #hold(route: Route, { time, step, top: page, hand }: Water): void {
    const { length } = this;
    const body = this.#body;
    const surface = this.#surface;
    const top = this.#top;
    this.#dash *= Math.exp(-1.7 * step);
    const { passage } = route;
    if (!route.sea && passage && page > passage.there - route.screen * 2)
      route.sea = tide.sea?.ready() === true;
    if (this.#unseen(route, step, top, page)) return;

    const rests = route.rests(top);
    const arrives = rests && route.sea && passage !== undefined && page >= passage.there;
    const least = rests ? route.least(this.#facing, top) : -Infinity;
    const most = rests ? route.most(this.#facing, top) : Infinity;
    // Its place in the next moment, as far as it has noticed the page.
    const at = (seconds: number): number =>
      route.keep(
        route.goal(this.#noticed + ((top - this.#noticed) / NOTICE) * seconds),
        this.#facing,
        top + this.#flow * seconds,
      );
    const goal = rests ? at(0) : this.#s;
    this.#flee(route, goal, top, page);
    let target: number;
    if (surface.going === "in") target = this.#s + length * this.#facing;
    else if (arrives) {
      // into its round, without stopping before it
      if (this.#way < 0) this.#head(1, page);
      target = route.end + length * (this.#facing > 0 ? 0.35 : 1.3);
    } else if (rests) {
      const sway = Math.sin(time * 0.37) * length * 0.05 + Math.sin(time * 0.23) * length * 0.04;
      target = goal + this.#flight + sway;
      // Left cut by the side of the window as the page comes to rest, it turns back into its room.
      const cut = !route.roomy(this.#s, this.#facing) && route.roomy(goal, this.#facing);
      const off = Math.max(least - this.#s, this.#s - most) / length;
      const back = (target - this.#s) * this.#way < 0;
      if (this.#still && back && off > (cut ? 0.1 : 0.5)) this.#head(-this.#way, page);
    } else target = this.#leave(route, top, page);
    // It finishes one turn before it begins another.
    const steady = !this.#turning && this.#grip > SETTLED && !surface.going;
    if (this.#way !== this.#facing && steady) this.#turn(route);

    // How fast its place goes along the river, the way the page goes or what is noticed of it:
    // where the window has more room all at once, it does not. And how fast the ends of its room do.
    const goes = rests ? (at(0.015) - at(-0.015)) / 0.03 : 0;
    const pace = goes * this.#flow > 0 || goes * (top - this.#noticed) > 0 ? goes : 0;
    const by = this.#flow * 0.015;
    const ebb = (route.least(this.#facing, top + by) - route.least(this.#facing, top - by)) / 0.03;
    const flood = (route.most(this.#facing, top + by) - route.most(this.#facing, top - by)) / 0.03;
    const [from, to] = route.ends(this.#s);
    const best = length * SPEED;
    const brake = length * PUSH * 1.2;
    const before = this.#v;
    const count = Math.ceil(step / SLICE - 1e-6);
    const dt = step / count;
    for (let k = 0; k < count; k++) {
      const facing = this.#facing;
      const left = (target - this.#s) * facing;
      const inside = rests && this.#s > least - 1 && this.#s < most + 1;
      const gain = 3.4 + 5 * this.#dash;
      const pull = Math.min(left * gain, Math.sqrt(Math.max(0, left) * length * PUSH * 0.7));
      const along = pace * facing * 0.9;
      // One that is ahead of its place lets that come.
      const want =
        left > 0
          ? along + Math.max(pull, inside ? 0 : Math.min(length * HASTE, left * 12))
          : along * clamp(1 + left / (length * 0.4));
      // It goes where it points, and never tail first.
      route.at(this.#s, 0, here);
      const points = (Math.cos(body.middle) * here[2]! + Math.sin(body.middle) * here[3]!) * facing;
      let v = clamp(want, 0, best * Math.max(0, points)) * facing;
      // it can stop before the side of the window cuts it, slow as it is to do so
      const coasts = Math.abs(this.#v) * SLOW;
      if (this.#s > least)
        v = Math.max(
          v,
          Math.min(ebb, 0) - Math.sqrt(Math.max(0, this.#s - least - coasts) * brake),
        );
      if (this.#s < most)
        v = Math.min(
          v,
          Math.max(flood, 0) + Math.sqrt(Math.max(0, most - this.#s - coasts) * brake),
        );
      const push = length * PUSH * dt;
      if (this.#turning) {
        this.#hairpin(route, Math.max(0, want) / length, dt);
        continue;
      }
      this.#v += clamp((v - this.#v) * (1 - Math.exp(-dt / SLOW)), -push, push);
      this.#s = clamp(this.#s + this.#v * dt, from, to);
      this.#settle(route, dt);
    }
    if (!this.#turning) this.#shy(time, step, hand);
    this.#offX = damp(this.#offX, 0, 5, step);
    this.#offY = damp(this.#offY, 0, 5, step);
    this.#seat(route);

    const work = clamp(
      Math.abs(this.#v) / (length * 3.4) +
        Math.max(0, (this.#v - before) * this.#facing) / step / (length * 24) +
        Math.abs(body.spin) / 9 +
        Math.abs(this.#nv) / 260,
      0.13,
    );
    this.effort = damp(this.effort, work, work > this.effort ? 9 : 2.2, step);
    if (surface.going && surface.pass(Math.max(Math.abs(this.#v) / length, PLUNGE) * step)) {
      this.#waits = surface.going === "in";
      if (this.#waits) this.light = 0;
      surface.clear();
    }
    if (!arrives || this.#s < route.end - length * 0.7) return;
    if (this.#facing < 0 || this.#turning || surface.going) return;
    const place = { x: this.#x, y: this.#y };
    this.#away = new Voyage(body, length, place, passage, Math.max(0, this.#v));
    this.#flight = this.#nv = this.#dash = 0;
  }

  /** Begins to turn round: into the window if it is near a side of it, or else over the middle of the stream. */
  #turn(route: Route): void {
    const { length } = this;
    const { way } = this.#body;
    const before = this.#facing;
    route.at(this.#s, 0, here);
    const [x, , , ty] = here as unknown as [number, number, number, number];
    const beside = Math.min(x, route.width - x) < length * WIDE && Math.abs(ty) > 0.4;
    const inward = (x < route.width / 2 ? -1 : 1) * Math.sign(ty);
    const over = beside ? inward : this.#n > 0 ? -1 : 1;
    this.#side = over * before;
    this.#bend = this.#s + before * LEAD * length;
    this.#began = this.#n;
    // Both arms of the hairpin lie as far from the middle, if the side of the window leaves the room.
    const out = over * ty;
    const room = (out > 0 ? x : route.width - x) - SIDE - Math.abs(this.#n);
    this.#moves = clamp(room / Math.max(0.01, Math.abs(out)), 0, length * WIDE * 0.5) * -over;
    for (let i = 0; i < NODES - 1; i++) this.#slack[i] = between(this.#lies(route, i), way[i]!);
    this.#gone = 0;
    this.#pace = Math.max(Math.abs(this.#v) / length, BURST * 0.6);
    this.#facing = -before;
    this.#turning = true;
    this.#grip = 1;
  }

  /** Through the hairpin: every part of the body lies where the way through it leads, along the stream. */
  #hairpin(route: Route, wanted: number, dt: number): void {
    const { length } = this;
    const body = this.#body;
    const before = -this.#facing;
    const whole = 1 + HAIRPIN;
    const leaves = this.#gone > whole * 0.55;
    this.#pace = damp(this.#pace, leaves ? Math.max(LEAVES, wanted) : BURST, 14, dt);
    this.#gone = Math.min(whole, this.#gone + this.#pace * dt);
    const middle = this.#gone - LEAD;
    this.#s = this.#bend + before * reaches(middle) * length;
    // The bend is moved over the middle of the stream, and the fish makes for that on its way out.
    const wide = this.#side * before * WIDE * length;
    const back = -0.9 * (this.#began + wide + this.#moves);
    const from = (LEAD + HAIRPIN) * 0.9;
    this.#n =
      this.#began +
      wide * (bent(aside, middle) / WIDE) +
      this.#moves * smoothstep(0, HAIRPIN * 1.4, this.#gone) +
      back * smoothstep(from, whole, this.#gone);
    const along = clamp((this.#gone - from) / (whole - from), 0, 1);
    const lean =
      this.#facing * Math.atan((back * 6 * along * (1 - along)) / (whole - from) / length);
    this.#v = this.#facing * this.#pace * length * smoothstep(HAIRPIN * 0.5, HAIRPIN, middle);
    this.#nv = 0;
    const heading = body.heading;
    const fades = Math.exp(-16 * dt);
    for (let i = 0; i < NODES - 1; i++) {
      const at = this.#gone - (i + 0.5) / (NODES - 1);
      route.at(this.#bend, before * reaches(at) * length, part);
      this.#slack[i] = this.#slack[i]! * fades;
      const to =
        Math.atan2(part[3]! * before, part[2]! * before) +
        this.#side * bent(round, at) +
        lean * smoothstep(HAIRPIN * 0.7, HAIRPIN * 1.3, at) +
        this.#slack[i]!;
      body.way[i] = body.way[i]! + between(body.way[i]!, to);
    }
    body.spin = (body.heading - heading) / dt;
    this.#turning = this.#gone < whole;
  }

  /** The body lies along the stream, or comes to do so with its head first. */
  #settle(route: Route, dt: number): void {
    const body = this.#body;
    const { way } = body;
    const speed = Math.abs(this.#v) / this.length;
    if (this.#grip < 1) {
      this.#grip = Math.min(1, this.#grip + dt / 0.55);
      body.steer(this.#lies(route, 0), AGILE, this.#side, dt);
      body.follow(Math.max(speed, SUPPLE), dt);
    } else body.spin = damp(body.spin, 0, 12, dt);
    const firm = this.#grip ** 2;
    const share = firm < 1 ? 1 - Math.exp(-(1.5 + (24 * firm) / (1 - firm)) * dt) : 1;
    // looking a little to where it moves aside
    const lean = Math.atan(this.#nv / (this.length * 1.6)) * this.#facing;
    for (let i = 0; i < NODES - 1; i++) {
      const aim = this.#lies(route, i) + lean * (1 - i / (NODES - 1));
      way[i] = way[i]! + between(way[i]!, aim) * share;
    }
    body.ease();
  }

  /**
   * Follows the scroll. It comes in uneven steps, while Safari folds its bar only nine times a
   * second, so its speed is not the difference of two frames but that of a mark that keeps up
   * with it. What the fish has noticed of it comes after.
   */
  #track(page: number, screen: number, step: number): void {
    if (Math.abs(page - this.#top) > screen) {
      this.#top = this.#noticed = page;
      this.#flow = 0;
      return;
    }
    for (let left = step; left > 1e-6; left -= SLICE) {
      const dt = Math.min(left, SLICE);
      const by = page - this.#top;
      this.#flow = clamp(this.#flow + by * 200 * dt, -9000, 9000);
      this.#top += (this.#flow + by * 28) * dt;
    }
    this.#noticed = damp(this.#noticed, this.#top, 1 / NOTICE, step);
    this.#slow = Math.abs(this.#flow) < this.length * REST ? this.#slow + step : 0;
  }

  /** The visitor goes on, or has turned round: so does the fish, at once if nobody sees it. */
  #heed(page: number, screen: number): void {
    const by = (page - this.#mark) * this.#way;
    if (by > 0) this.#mark = page;
    else if (by < (this.#waits ? -2 : -screen * BACK)) this.#head(-this.#way, page);
  }

  /** A startled fish keeps away from its place until the visitor moves the page. */
  #flee(route: Route, goal: number, top: number, page: number): void {
    if (this.#flight && Math.abs(page - this.#flightTop) > route.screen * BACK) this.#flight = 0;
    if (!this.#startled) return;
    this.#startled = false;
    const far = this.length * 1.9 + 60;
    // the way it is heading, if the window has room there
    let best = 0;
    for (const way of [this.#facing, -this.#facing]) {
      let gone = 0;
      while (gone < far) {
        route.at(goal, (gone + PATH_STEP) * way, part);
        const y = part[1]! - top;
        const x = part[0]!;
        if (y < 90 || y > route.screen - 60 || x < 10 || x > route.width - 10) break;
        gone += PATH_STEP;
      }
      if (gone > Math.abs(best) + this.length * 0.5) best = gone * way;
    }
    this.#flight = best;
    this.#flightTop = page;
    if (best) this.#head(Math.sign(best), page);
  }

  /** Swaying in the stream, and away from the hand, but never out of the water. */
  #shy(time: number, step: number, hand: Water["hand"]): void {
    const { length } = this;
    this.#route!.at(this.#s, 0, here);
    let away = Math.sin(time * 0.31) * Math.min(here[4]! * 0.12, length * 0.07);
    if (hand) {
      const reach = length * 0.42 + 46;
      const d = this.distance(hand.x, hand.y);
      if (d < reach) {
        const across = (hand.x - here[0]!) * -here[3]! + (hand.y - here[1]!) * here[2]!;
        away += (across > this.#n ? -1 : 1) * (1 - d / reach) * Math.min(110, length * 0.42);
      }
    }
    const banks = Math.max(4, here[4]! * 0.72 - length * 0.05);
    away = clamp(away, -banks, banks);
    // out of a turn it may be over them, and makes for the middle
    const most = Math.max(banks, Math.abs(this.#n));
    const pull = hand || most > banks ? 26 : 9;
    const drag = hand || most > banks ? 8.5 : 5.2;
    for (let left = step; left > 1e-6; left -= SLICE) {
      const dt = Math.min(left, SLICE);
      this.#nv += ((away - this.#n) * pull - this.#nv * drag) * dt;
      this.#n = clamp(this.#n + this.#nv * dt, -most, most);
    }
  }
}
