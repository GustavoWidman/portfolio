/**
 * How the salmon moves. It lives in the river: a place along its line, a little aside from the
 * middle of the stream, and a body that lies along the bends, all on the page. So wherever it is,
 * it is in the water, however late the script hears of the scroll.
 *
 * It follows the visitor without haste. A page that only goes a little up and down carries it
 * along with the water; it swims when its place would leave the window, and on to where it likes
 * to be once the page goes on that way or rests. When the page goes faster than it can swim, it
 * goes out of sight with the water around it, and swims back in along the river as soon as it can
 * keep up. At the end of the page it leaves the river for the sea (`leap.ts`).
 */
import { clamp, damp, mix, smoothstep } from "../clock";
import { between, Chain, LEAD } from "./chain";
import { NODES } from "./fish";
import { PATH_STEP } from "./format";
import { Voyage } from "./leap";
import { tide } from "./tide";
import type { Passage } from "./leap";

interface Bed {
  /** The work covers the river between these heights of the page, after the first reach. */
  cover?: readonly [number, number];
  width: number;
  height: number;
  screen: number;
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
/** The part it may be carried through before it swims, from its top. */
const HIGHEST = 0.17;
const LOWEST = 0.85;
/** Points on each side that even out the line, twice, so that a body can lie along it. */
const EVEN = 4;
/** The run the fish takes before it leaps, in body lengths. */
const RUN = 0.6;
/** Places along the body that are looked at to tell whether any of it is in sight. */
const LOOKS = [-0.36, 0, 0.32, 0.64];
/** How far above and below the window it still counts as seen, as the page may be a little on. */
const UNSURE = 56;

const spot = new Float32Array(5);

/** One line down the page made of the lines of all reaches, and where the visitor's place is on it. */
export class Route {
  readonly width: number;
  readonly screen: number;
  readonly passage: Passage | undefined;
  readonly #body: number;
  readonly #cover: readonly [number, number] | undefined;
  readonly #points: Float32Array;
  /** First point of every reach, and the end of the last. */
  readonly #starts: number[] = [0];
  readonly #places: Float32Array;
  /** How far up and down the river from there it is still well in the window. */
  readonly #first: Float32Array;
  readonly #last: Float32Array;

  constructor(
    paths: Float32Array[],
    { cover, width, height, screen, opening, body, passage }: Bed,
  ) {
    this.width = width;
    this.screen = screen;
    this.passage = passage;
    this.#body = body;
    this.#cover = cover;
    let lines = paths.filter((path) => path.length >= 6);
    // Without any water it keeps out of sight.
    if (!lines.length) lines = [new Float32Array([-body * 3, 0, 9, -body * 3, height, 9])];
    this.#points = new Float32Array(lines.reduce((sum, path) => sum + path.length, 0));
    for (const path of lines) {
      const start = this.#starts.at(-1)!;
      this.#points.set(even(even(path)), start * 3);
      this.#starts.push(start + path.length / 3);
    }
    this.#places = this.#lay(height, opening);
    this.#first = this.#places.slice();
    this.#last = this.#places.slice();
    this.#open();
  }

  /**
   * For every position of the scroll, a point of the line inside the window. As long as it is
   * in the middle part any of them will do, so the fish takes the way through all of them that
   * asks for the least speed: it starts early into a bend and is late out of it.
   */
  #lay(height: number, opening: number): Float32Array {
    const { width, screen, passage } = this;
    const p = this.#points;
    const end = this.#starts.at(-1)!;
    const brink = this.#brink;
    const rows = Math.ceil(height / ROW) + 1;
    const low = new Float32Array(rows).fill(-1);
    const high = new Float32Array(rows).fill(-1);
    const edge = this.#cover ? this.#cover[1] + this.#body * 0.7 : -1;
    const second = this.#cover && this.#starts.length > 2 ? this.#starts[1]! : end;
    let past = second; // the first point that is wholly out from under the work
    while (past < end - 1 && p[past * 3 + 1]! < edge) past++;
    const whole = this.#whole(second);
    for (let k = 0; k < rows; k++) {
      const top = k * ROW;
      const opened = smoothstep(0, screen, top);
      const down = mix(opening + 0.04, LOWER, opened);
      // where all of it is in the window, a little higher up if need be, or else its middle
      for (const [from, to, all] of [
        [UPPER, down, true],
        [HIGHEST, down, true],
        [UPPER, down, false],
      ] as const) {
        for (let i = 0; i < end; i++) {
          const x = p[i * 3]!;
          const y = p[i * 3 + 1]! - top;
          if (y < screen * from || y > screen * to) continue;
          if (all ? !whole[i] : x < 0 || x > width) continue;
          if (low[k]! < 0) low[k] = i;
          high[k] = passage ? Math.min(i, Math.max(low[k]!, brink)) : i;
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

  /** Which points have room for all of a fish: between the sides of the window, and out from under the work. */
  #whole(second: number): Uint8Array {
    const p = this.#points;
    const whole = new Uint8Array(this.#starts.at(-1)!);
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

  /** Finds how much of the river around each place is in the window without a gap. */
  #open(): void {
    const { width, screen, passage } = this;
    const p = this.#points;
    const edge = this.#cover ? this.#cover[1] + this.#body * 0.7 : -1;
    for (let k = 0; k < this.#places.length; k++) {
      const top = k * ROW;
      const reach = this.#reach(this.#places[k]!);
      const from = this.#starts[reach]!;
      const to = this.#starts[reach + 1]! - 1;
      const high = Math.max(top + screen * HIGHEST, reach > 0 && top + screen > edge ? edge : 0);
      const low = top + screen * LOWEST;
      const open = (i: number): boolean => {
        const x = p[i * 3]!;
        const y = p[i * 3 + 1]!;
        return x >= 0 && x <= width && y >= high && y <= low;
      };
      const middle = clamp(Math.round(this.#places[k]!), from, to);
      if (!open(middle)) continue;
      let first = middle;
      let last = middle;
      while (first > from && open(first - 1)) first--;
      const end = passage && reach === this.#starts.length - 2 ? Math.max(middle, this.#brink) : to;
      while (last < end && open(last + 1)) last++;
      this.#first[k] = Math.min(first, this.#places[k]!);
      this.#last[k] = Math.max(last, this.#places[k]!);
    }
  }

  /** The last point it waits at: a run away from the edge of the sea. */
  get #brink(): number {
    return this.#starts.at(-1)! - 1 - Math.ceil((RUN * this.#body) / PATH_STEP);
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

  /** The end of the river, in pixels along the route. */
  get end(): number {
    return (this.#starts.at(-1)! - 1.001) * PATH_STEP;
  }

  /** Where the fish belongs when the page is scrolled to `top`, in pixels along the route. */
  goal(top: number): number {
    return this.#read(this.#places, top);
  }

  /** The place nearest to `s` that is well in the window when the page is scrolled to `top`. */
  keep(s: number, top: number): number {
    return clamp(s, this.#read(this.#first, top), this.#read(this.#last, top));
  }

  #read(table: Float32Array, top: number): number {
    const last = table.length - 1;
    const k = clamp(top / ROW, 0, last);
    const a = table[k | 0]!;
    const b = table[Math.min(last, (k | 0) + 1)]!;
    return (this.#reach(a) === this.#reach(b) ? mix(a, b, k % 1) : a) * PATH_STEP;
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
  shows(s: number, facing: number, top: number): boolean {
    const { width, screen } = this;
    const cover = this.#cover;
    const spare = this.#body * 0.12;
    return LOOKS.some((share) => {
      this.at(s, -share * this.#body * facing, spot);
      const x = spot[0]!;
      const y = spot[1]!;
      if (cover && y > cover[0] + spare && y < cover[1] - spare) return false;
      return x > -spare && x < width + spare && y > top - UNSURE && y < top + screen + UNSURE;
    });
  }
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
/** Its speed when it runs for the leap. */
const RUNNING = 8;
/** How fast it is set back when it does not look where it is taken. */
const SLIP = 0.55;
/** Seconds until most of a move of the page has reached it. */
const NOTICE = 0.42;
/** Behind by this much, in body lengths, it turns round; a fright makes it turn sooner. */
const BEHIND = 0.95;
const SCARED = 0.4;
/** Where the stream is narrower to each side than this, in body lengths, it dives to turn. */
const TIGHT = 0.42;
/** Seconds such a dive takes, and how long the salmon looks at its deepest. */
const DIVE = 0.46;
const STEEP = 0.5;
/** The longest step it is moved by at once. */
const SLICE = 1 / 110;

const here = new Float32Array(5);
const part = new Float32Array(5);

export class Swimmer {
  readonly length: number;
  effort = 0.2;
  /** 1 in open water, less where the stream is thin. */
  room = 1;
  /** How much of it is seen: less while it goes under. */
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
  /** Down the river or up, whether it is turning round, and how firmly it lies in the stream after that. */
  #facing = 1;
  #turning = false;
  #grip = 1;
  /** Out of the river: in the rapids, or on its way under because the river itself is another. */
  #adrift = false;
  /** Where it hangs on the page. */
  #x = 0;
  #y = 0;
  /** How much of a dive is over, while it turns in one, and whether it has turned. */
  #dive: number | undefined;
  #turned = false;
  /** For how long nobody has seen it. */
  #hidden = 0;
  /** What is left of a small step from one river to the next. */
  #offX = 0;
  #offY = 0;
  /** The scroll without its unevenness, its speed, and as much of it as the fish has noticed. */
  #top = 0;
  #flow = 0;
  #noticed = 0;
  /** The scroll of the last frame. */
  #page = 0;
  #dash = 0;
  #startled = false;
  /** Away from the river, at sea or on its way. */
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

  /** Where it is while it is not in the river. */
  get away(): Voyage | undefined {
    return this.#away;
  }

  /** Puts the fish at rest where the visitor is. */
  place(route: Route, top: number): void {
    this.#route = route;
    this.#away = undefined;
    this.#top = this.#noticed = this.#page = top;
    this.#flow = this.#flight = this.#dash = 0;
    this.#startled = false;
    this.#lie(route, route.goal(top), 1);
    this.#hang();
  }

  /** Lays it into the stream at `s`, at rest. */
  #lie(route: Route, s: number, facing: number): void {
    const { way } = this.#body;
    this.#s = s;
    this.#facing = facing;
    this.#v = this.#n = this.#nv = this.#offX = this.#offY = 0;
    this.#adrift = this.#turning = false;
    this.#dive = undefined;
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
    const dive = this.#dive === undefined ? 0 : Math.sin(this.#dive * Math.PI);
    const length = this.length * (1 - (1 - STEEP) * dive);
    this.#body.hang(this.#x, this.#y, length);
    if (this.#grip < 1 && !this.#adrift && !this.#away) this.#squeeze(this.#route!);
    // the tail steers while it turns
    const beating = this.effort * (1 - 0.55 * smoothstep(1.5, 5, Math.abs(this.#body.spin)));
    this.#body.stroke(length, beating, this.beat);
  }

  /** A fish that turns round is longer than a brook is wide: seen from above it shortens. */
  #squeeze(route: Route): void {
    const { rope } = this.#body;
    route.at(this.#s, 0, here);
    const [x, y, tx, ty] = here as unknown as [number, number, number, number];
    const banks = Math.max(here[4]!, this.length * 0.09);
    for (let i = 0; i < NODES * 2; i += 2) {
      const along = (rope[i]! - x) * tx + (rope[i + 1]! - y) * ty;
      route.at(this.#s, along, part);
      const dx = rope[i]! - part[0]!;
      const dy = rope[i + 1]! - part[1]!;
      const aside = dy * part[2]! - dx * part[3]!;
      const back = (banks * Math.tanh(aside / banks) - aside) * (1 - this.#grip ** 2);
      rope[i] = rope[i]! - part[3]! * back;
      rope[i + 1] = rope[i + 1]! + part[2]! * back;
    }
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

  /** Off it goes, the way it is heading, and waits there. At sea it leaps. */
  dart(): void {
    if (this.#away) {
      this.hop();
      return;
    }
    this.#dash = 1;
    this.#startled = true;
  }

  /** A leap over the light on the sea, if it is there. */
  hop(): void {
    this.#away?.hop(this.#top);
  }

  swim(route: Route, water: Water): void {
    const { step, top: page, rapids } = water;
    if (!this.#route) this.place(route, page);
    if (step <= 0) return;
    this.#track(Math.max(0, page), route.screen, step);
    if (route !== this.#route) this.#change(route);
    if (rapids?.on && !this.#adrift) {
      const seen = this.#away
        ? this.#away.y - page < route.screen
        : route.shows(this.#s, this.#facing, page);
      this.#away = undefined;
      // One that is out of sight comes from behind.
      if (!seen) {
        this.#x = rapids.x;
        this.#y = page + (rapids.way > 0 ? -this.length : route.screen + this.length);
        this.#body.straighten((Math.PI / 2) * rapids.way);
      }
      this.#adrift = true;
      this.#dive = undefined;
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

  /** At sea, or on its way there or back. */
  #roam(away: Voyage, route: Route, { step, top: page }: Water): void {
    const here = away.step(page, this.#top, innerHeight, step);
    this.#x = away.x;
    this.#y = away.y;
    this.effort = away.effort;
    this.light = away.light;
    if (here) return;
    this.#away = undefined;
    const { way } = this.#body;
    const shape = way.slice();
    const { from } = route.passage!;
    const landed = Math.hypot(away.x - from.x, away.y - from.y) < 2;
    this.#lie(route, landed ? route.end : route.goal(page), landed ? -1 : 1);
    if (!landed) {
      if (route.shows(this.#s, 1, page)) this.#enter(route, route.goal(page), -1, page);
      return;
    }
    way.set(shape);
    this.#grip = 0.2;
    this.#v = -this.length * 2.4;
  }

  /** Another river: it goes on in it if that runs where the fish is, and under if not. */
  #change(route: Route, by = 0): void {
    this.#top += by;
    this.#noticed += by;
    this.#page += by;
    this.#y += by;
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
      return;
    }
    const seen = this.#route!.shows(this.#s, this.#facing, this.#page - by) || this.#adrift;
    this.#route = route;
    this.#flight = 0;
    if (this.#adrift) return;
    if (!seen) {
      this.#lie(route, route.goal(this.#top), 1);
      return;
    }
    const goal = route.goal(this.#top);
    let best = this.length * 0.8;
    let at: number | undefined;
    for (let s = goal - this.length * 5; s < goal + this.length * 5; s += PATH_STEP) {
      route.at(goal, s - goal, part);
      const off = Math.hypot(part[0]! - this.#x, part[1]! - this.#y);
      if (off < best) {
        best = off;
        at = clamp(s, ...route.ends(goal));
      }
    }
    if (at === undefined) {
      this.#adrift = true;
      return;
    }
    route.at(at, 0, here);
    this.#s = at;
    this.#n = this.#nv = 0;
    this.#offX = this.#x - here[0]!;
    this.#offY = this.#y - here[1]!;
    this.#grip = Math.min(this.#grip, 0.2);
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
    this.#lie(route, route.goal(this.#top), 1);
    this.#enter(route, route.goal(this.#top), 1, page);
  }

  /** Goes on from just outside the window, on the side of the river it was left on. */
  #enter(route: Route, goal: number, way: number, top: number): void {
    const [from, to] = route.ends(goal);
    let s = goal;
    while (route.shows(s, way, top) && s > from && s < to) s -= way * PATH_STEP * 2;
    this.#lie(route, clamp(s, from, to), way);
    this.#v = way * this.length * SPEED * 0.5;
  }

  /** In the river. */
  #hold(route: Route, { time, step, top: page, hand }: Water): void {
    const { length } = this;
    const body = this.#body;
    const top = this.#top;
    this.#dash *= Math.exp(-1.7 * step);
    const goal = route.keep(route.goal(this.#noticed), top);
    this.#flee(route, goal, top);
    const { passage } = route;
    const leaves = passage !== undefined && page >= passage.leave && tide.sea?.ready() === true;

    if (route.shows(this.#s, this.#facing, page)) this.#hidden = 0;
    else {
      // Out of sight it need not swim all the way. It is not back in the same moment.
      this.#hidden += step;
      if (this.#hidden < 0.12) {
        this.#seat(route);
        return;
      }
      if (leaves) {
        // it was left behind, and catches up from beyond the edge of the window
        this.#lie(route, route.end, 1);
        this.#leave(passage);
        return;
      }
      const way = goal < this.#s ? -1 : 1;
      if (!route.shows(goal, way, page)) {
        this.#lie(route, goal, 1);
        this.effort = damp(this.effort, 0.2, 3, step);
        return;
      }
      const { effort } = this;
      const was = this.#s;
      const pace = this.#v;
      this.#enter(route, goal, way, page);
      const [from, to] = route.ends(goal);
      if (was > from && was < to && (goal - was) * way < (goal - this.#s) * way) {
        this.#lie(route, was, way);
        this.#v = pace * way > 0 ? pace : 0;
      }
      this.effort = Math.max(effort, 0.6);
    }

    const sway = Math.sin(time * 0.37) * length * 0.05 + Math.sin(time * 0.23) * length * 0.04;
    const target = leaves ? route.end + length : goal + this.#flight + sway;
    // How fast its place goes along the river with the page.
    const ahead = (seconds: number): number =>
      route.keep(
        route.goal(this.#noticed + ((top - this.#noticed) / NOTICE) * seconds),
        top + this.#flow * seconds,
      );
    const pace = (ahead(0.015) - ahead(-0.015)) / 0.03;
    const [from, to] = route.ends(this.#s);
    const best = length * (leaves ? RUNNING : SPEED);
    const slip = length * SLIP;
    const before = this.#v;
    const count = Math.ceil(step / SLICE - 1e-6);
    const dt = step / count;
    for (let k = 0; k < count; k++) {
      const left = target - this.#s;
      const far = Math.abs(left);
      const gain = 3.4 + 5 * this.#dash;
      const pull = Math.sign(left) * Math.min(far * gain, Math.sqrt(far * length * PUSH * 0.7));
      const want = clamp(pace * 0.9 + pull, -best, best);
      // Set back a little it lets the water take it; to go anywhere it turns round.
      if (
        !this.#turning &&
        this.#dive === undefined &&
        want * this.#facing < -length * 0.9 &&
        left * this.#facing < -length * (this.#dash > 0.5 ? SCARED : BEHIND)
      ) {
        route.at(this.#s, 0, here);
        if (here[4]! < length * TIGHT) {
          if (this.#grip === 1) this.#dive = 0;
          this.#turned = false;
        } else {
          this.#facing = -this.#facing;
          this.#turning = true;
          this.#grip = 0;
        }
      }
      if (this.#dive !== undefined) this.#under(route, dt);
      // It goes where it points.
      route.at(this.#s, 0, here);
      const points = Math.cos(body.middle) * here[2]! + Math.sin(body.middle) * here[3]!;
      const free = this.#dive === undefined ? 1 : Math.abs(1 - 2 * this.#dive);
      const v = clamp(want, Math.min(-slip, best * points), Math.max(slip, best * points)) * free;
      const push = length * PUSH * dt;
      this.#v += clamp((v - this.#v) * (1 - Math.exp(-13 * dt)), -push, push);
      this.#s = clamp(this.#s + this.#v * dt, from, to);
      this.#bend(route, dt);
    }
    this.#shy(time, step, hand);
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
    if (leaves && this.#facing > 0 && this.#s >= to - 1) this.#leave(passage);
  }

  /** Out of the river. */
  #leave(way: Passage): void {
    const here = { x: this.#x, y: this.#y };
    this.#away = new Voyage(this.#body, this.length, here, way, this.#top, this.#flow);
    this.#flight = this.#nv = 0;
    this.#dash = 0;
    this.#dive = undefined;
    this.light = 1;
  }

  /** Turns round where the stream has no room for it: down, and up again the other way. */
  #under(route: Route, dt: number): void {
    this.#dive! += dt / DIVE;
    if (!this.#turned && this.#dive! >= 0.5) {
      this.#turned = true;
      this.#facing = -this.#facing;
      const { way } = this.#body;
      for (let i = 0; i < NODES - 1; i++) way[i] = this.#lies(route, i);
      this.#body.spin = 0;
      this.#grip = 1;
    }
    if (this.#dive! >= 1) this.#dive = undefined;
    this.light = this.#dive === undefined ? 1 : smoothstep(0.12, 0.8, Math.abs(1 - 2 * this.#dive));
  }

  /** The body lies along the stream. When it turns round the head goes first and the rest follows. */
  #bend(route: Route, dt: number): void {
    const body = this.#body;
    const { way } = body;
    const speed = Math.abs(this.#v) / this.length;
    if (this.#turning) {
      const to = this.#lies(route, 0);
      body.steer(to, 6.4, this.#n * this.#facing > 0 ? 1 : -1, dt);
      body.follow(Math.max(speed, 1.2), dt);
      if (Math.abs(between(body.heading, to)) < 0.4) this.#turning = false;
      return;
    }
    if (this.#grip < 1) {
      this.#grip = Math.min(1, this.#grip + dt / 0.55);
      body.steer(this.#lies(route, 0), 6.4, 1, dt);
      body.follow(Math.max(speed, 1.2), dt);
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
  }

  /** How far a startled fish keeps from its place, until the page brings its place to it. */
  #flee(route: Route, goal: number, top: number): void {
    const far = this.length * 1.9 + 60;
    if (this.#startled) {
      this.#startled = false;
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
      this.#flightTop = top;
      return;
    }
    if (!this.#flight) return;
    const by = top - this.#flightTop;
    this.#flightTop = top;
    const left = Math.abs(this.#flight) - Math.max(0, by * Math.sign(this.#flight));
    // Called back the other way, it comes.
    const kept = by * this.#flight < 0 ? left + by * Math.sign(this.#flight) * 2 : left;
    this.#flight = Math.max(0, kept) * Math.sign(this.#flight);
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
    for (let left = step; left > 1e-6; left -= SLICE) {
      const dt = Math.min(left, SLICE);
      this.#nv += ((away - this.#n) * (hand ? 26 : 9) - this.#nv * (hand ? 8.5 : 5.2)) * dt;
      this.#n = clamp(this.#n + this.#nv * dt, -banks, banks);
    }
  }
}
