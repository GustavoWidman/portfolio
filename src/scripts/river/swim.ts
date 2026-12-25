/**
 * How a fish moves. It keeps to a line down the river, chases the place the visitor is
 * looking at, and its body follows its head like a rope, so a bend, a dart and a turn all
 * come from where the head went.
 */
import { clamp, mix, smoothstep } from "../clock";
import { NODES } from "./fish";
import { PATH_STEP } from "./format";

/** One line down the page made of the lines of both reaches, and where the visitor's place is on it. */
export class Route {
  readonly #points: Float32Array;
  /** Length of the first reach; the second starts right after it. */
  readonly split: number;
  readonly length: number;
  readonly cover: readonly [number, number];
  readonly #scroll: Float32Array;
  readonly #screen: number;

  constructor(
    paths: [Float32Array, Float32Array],
    cover: readonly [number, number],
    width: number,
    height: number,
    screen: number,
    opening: number,
    body: number,
  ) {
    this.#points = new Float32Array(paths[0].length + paths[1].length);
    this.#points.set(paths[0]);
    this.#points.set(paths[1], paths[0].length);
    this.split = paths[0].length / 3;
    this.length = this.#points.length / 3;
    this.cover = cover;
    this.#screen = screen;

    // For every position of the scroll, the point nearest to where the eye rests, among those
    // inside the window's sides; evened out so the fish is never asked to jump.
    const steps = Math.ceil(height / 32) + 1;
    const raw = new Float32Array(steps);
    for (let k = 0; k < steps; k++) {
      const top = k * 32;
      const lower = top + screen * 0.5 > (cover[0] + cover[1]) / 2;
      const from = lower ? this.split : 0;
      const to = lower ? this.length : this.split;
      const eye = top + screen * mix(opening, 0.54, smoothstep(0, screen * 0.9, top));
      let best = Infinity;
      let at = from;
      for (let i = from; i < to; i++) {
        const x = this.#points[i * 3]!;
        const off = Math.max(0, 30 - x, x - width + 30);
        const cost = Math.abs(this.#points[i * 3 + 1]! - eye) + Math.min(off, 60) * 4;
        if (cost < best) {
          best = cost;
          at = i;
        }
      }
      // past the stage it waits just below the edge
      if (lower) at = Math.max(at, this.#find(cover[1] + body * 0.62, from, to));
      raw[k] = at;
    }
    this.#scroll = raw.map((_, k) => {
      const lower = raw[k]! >= this.split;
      let sum = 0;
      let weight = 0;
      for (let d = -5; d <= 5; d++) {
        const value = raw[clamp(k + d, 0, steps - 1)]!;
        if (value >= this.split !== lower) continue;
        const w = 6 - Math.abs(d);
        sum += value * w;
        weight += w;
      }
      return sum / weight;
    });
    for (let k = 1; k < steps; k++)
      this.#scroll[k] = Math.max(this.#scroll[k]!, this.#scroll[k - 1]!);
  }

  #find(y: number, from: number, to: number): number {
    for (let i = from; i < to; i++) if (this.#points[i * 3 + 1]! >= y) return i;
    return to - 1;
  }

  /** Where the fish belongs when the page is scrolled to `top`, in pixels along the route. */
  goal(top: number): number {
    const k = clamp(top / 32, 0, this.#scroll.length - 1.001);
    const a = this.#scroll[k | 0]!;
    const b = this.#scroll[(k | 0) + 1]!;
    return (a < this.split && b >= this.split ? a : mix(a, b, k % 1)) * PATH_STEP;
  }

  /** The part of the route inside the window where a body of this length, heading this way, is all in view. */
  window(top: number, at: number, body: number, out: [number, number]): void {
    const lower = at >= this.split * PATH_STEP;
    const from = lower ? this.split : 0;
    const to = lower ? this.length : this.split;
    const room = Math.min(Math.abs(body), this.#screen * 0.3);
    const above = 70 + (body > 0 ? room : 0);
    const below = 36 + (body < 0 ? room : 0);
    out[0] = top <= 0 ? from * PATH_STEP : this.#find(top + above, from, to) * PATH_STEP;
    out[1] = this.#find(top + this.#screen - below, from, to) * PATH_STEP;
  }

  lower(at: number): boolean {
    return at >= this.split * PATH_STEP;
  }

  /** Writes x, y and the direction of the route at `s` pixels, and half the width of the stream. */
  at(s: number, out: Float32Array): void {
    const lower = this.lower(s);
    const first = lower ? this.split : 0;
    const last = (lower ? this.length : this.split) - 1;
    const u = clamp(s / PATH_STEP, first, last - 0.001);
    const i = u | 0;
    const f = u - i;
    const p = this.#points;
    const a = Math.max(first, i - 1) * 3;
    const b = i * 3;
    const c = b + 3;
    const d = Math.min(last, i + 2) * 3;
    out[0] = mix(p[b]!, p[c]!, f);
    out[1] = mix(p[b + 1]!, p[c + 1]!, f);
    const tx = mix(p[c]! - p[a]!, p[d]! - p[b]!, f);
    const ty = mix(p[c + 1]! - p[a + 1]!, p[d + 1]! - p[b + 1]!, f);
    const l = Math.hypot(tx, ty) || 1;
    out[2] = tx / l;
    out[3] = ty / l;
    out[4] = mix(p[b + 2]!, p[c + 2]!, f);
  }
}

export interface Water {
  time: number;
  step: number;
  top: number;
  /** The hand near the water, if any. */
  hand?: { x: number; y: number };
}

const here = new Float32Array(5);
const there = new Float32Array(5);
const seen: [number, number] = [0, 0];

export class Swimmer {
  /** The spine as drawn, nose first. */
  readonly spine = new Float32Array(NODES * 2);
  readonly #rope = new Float32Array(NODES * 2);
  length: number;
  effort = 0.2;
  /** 1 in open water, less where the stream is thin. */
  room = 1;
  /** Turned by half a circle every stroke of the tail. */
  beat = 0;
  /** Along the route, and across it from the middle of the stream. */
  s = -1;
  #v = 0;
  #n = 0;
  #nv = 0;
  #facing = 1;
  #turn = 0;
  #side = 1;
  #hurry = 1;
  #dash = 0;
  #wait = -1;
  #waitTop = 0;
  /** Where the visitor's place was, and how fast it moves. */
  #last = 0;
  #flow = 0;

  constructor(length: number) {
    this.length = length;
  }

  /** Puts the fish at rest where the visitor is. */
  place(route: Route, top: number): void {
    this.s = this.#last = route.goal(top);
    this.#flow = 0;
    this.#n = 0;
    this.#v = this.#nv = this.#turn = 0;
    this.#facing = 1;
    this.#wait = -1;
    this.#lay(route);
    this.#bend();
  }

  #lay(route: Route): void {
    const seg = this.length / (NODES - 1);
    for (let i = 0; i < NODES; i++) {
      route.at(this.s - this.#facing * i * seg, there);
      this.#rope[i * 2] = there[0]! - there[3]! * this.#n;
      this.#rope[i * 2 + 1] = there[1]! + there[2]! * this.#n;
    }
  }

  /** Nearest distance from the body to a point. */
  distance(x: number, y: number): number {
    let best = Infinity;
    for (let i = 0; i < NODES; i++) {
      best = Math.min(best, Math.hypot(this.spine[i * 2]! - x, this.spine[i * 2 + 1]! - y));
    }
    return best;
  }

  /** Off it goes, down the river, and waits there. */
  dart(top: number): void {
    this.#dash = 1;
    this.#wait = this.s + this.length * 1.9 + 60;
    this.#waitTop = top;
  }

  swim(route: Route, { time, step, top, hand }: Water): void {
    const { length } = this;
    let goal = route.goal(top);
    if (this.s < 0 || route.lower(goal) !== route.lower(this.s)) {
      this.place(route, top);
      return;
    }
    this.#flow +=
      (clamp((goal - this.#last) / step, -6000, 6000) - this.#flow) * (1 - Math.exp(-step * 11));
    this.#last = goal;
    route.window(top, this.s, length * 0.8 * this.#facing, seen);
    const low = Math.min(seen[0], goal);
    const high = Math.max(seen[1], goal);
    if (this.#wait >= 0) {
      const ahead = Math.min(this.#wait, high);
      if (goal >= ahead || top < this.#waitTop - 60) this.#wait = -1;
      else goal = ahead;
    }
    goal += Math.sin(time * 0.37) * length * 0.05 + Math.sin(time * 0.23) * length * 0.04;

    const want = goal - this.s;
    route.at(this.s, here);
    let shift = 0; // how far the current carries the body without it swimming
    // Carried a little too far it lets the current take it back; to go anywhere it turns round.
    const called = this.#flow * this.#facing < -40 || this.#dash > 0.5;
    if (!this.#turn && want * this.#facing < -length * (called ? 0.4 : 1.2)) {
      this.#turn = 0.001;
      this.#hurry = clamp(Math.abs(want) / length / 1.6, 1, 2.2);
      // towards the side with more water
      this.#side = this.#n > 0 ? -1 : 1;
      if (Math.abs(this.#n) < 3) this.#side = Math.sin(time * 9) > 0 ? 1 : -1;
    }
    this.room = clamp(here[4]! / 90, 0.15, 1);
    const radius = clamp(here[4]! * 0.5, length * 0.07, length * 0.2);
    if (this.#turn) {
      const time_ = 0.95 / this.#hurry;
      this.#turn += step / time_;
      const speed = (Math.PI * radius) / time_;
      const angle = Math.PI * smoothstep(0, 1, Math.min(1, this.#turn));
      this.s += Math.cos(angle) * this.#facing * speed * step;
      this.#n += Math.sin(angle) * this.#side * speed * step;
      this.#v = Math.cos(angle) * this.#facing * speed;
      this.#nv = 0;
      this.effort += (0.75 - this.effort) * (1 - Math.exp(-step * 9));
      if (this.#turn >= 1) {
        this.#turn = 0;
        this.#facing = -this.#facing;
      }
    } else {
      this.#dash *= Math.exp(-step * 1.7);
      // Most of the pace comes from the scroll itself; the rest is catching up.
      const pull = clamp(want * (9 + 20 * this.#dash), -2600, 2600 + 4200 * this.#dash);
      const before = this.#v;
      this.#v += (pull - (this.#v - this.#flow * 0.62) * (4.8 + 2 * this.#dash)) * step;
      if (this.#v * this.#facing < 0) {
        // against its own heading it only drifts
        this.#v = clamp(this.#v, -length * 0.3, length * 0.3);
        shift = this.#v * step;
      }
      this.s += this.#v * step;
      const work = clamp(
        Math.abs(this.#v) / (length * 3.4) +
          Math.max(0, (this.#v - before) * this.#facing) / step / (length * 24) +
          Math.abs(this.#nv) / 260,
      );
      this.effort +=
        (Math.max(0.13, work) - this.effort) *
        (1 - Math.exp(-step * (work > this.effort ? 9 : 2.2)));
    }

    // The window is never left behind.
    const held = clamp(this.s, low, high);
    if (held !== this.s) {
      const push = held - this.s;
      if (push * this.#facing < 0) shift += push;
      this.s = held;
      this.effort = Math.max(this.effort, clamp(Math.abs(push) / step / 1600, 0, 0.8));
    }

    let away = Math.sin(time * 0.31) * Math.min(here[4]! * 0.12, length * 0.07);
    if (hand) {
      const reach = length * 0.42 + 46;
      const d = this.distance(hand.x, hand.y);
      if (d < reach) {
        const across = (hand.x - here[0]!) * -here[3]! + (hand.y - here[1]!) * here[2]!;
        away += (across > this.#n ? -1 : 1) * (1 - d / reach) * Math.min(110, length * 0.42);
      }
    }
    // It does not leave the water.
    const banks = Math.max(8, here[4]! * 0.72 - length * 0.05);
    away = clamp(away, -banks, banks);
    if (!this.#turn) {
      this.#nv += ((away - this.#n) * (hand ? 26 : 9) - this.#nv * (hand ? 8.5 : 5.2)) * step;
      this.#n += this.#nv * step;
    }
    this.#pull(route, shift, this.#turn ? 0 : 1 - Math.exp(-step * 2.4));
    this.beat += step * (2.3 + 17 * this.effort);
    this.#bend();
  }

  #pull(route: Route, shift: number, settle: number): void {
    const rope = this.#rope;
    const seg = this.length / (NODES - 1);
    route.at(this.s, there);
    const x = there[0]! - there[3]! * this.#n;
    const y = there[1]! + there[2]! * this.#n;
    if (Math.hypot(x - rope[0]!, y - rope[1]!) > 700) {
      this.#lay(route);
      return;
    }
    if (shift) {
      route.at(this.s - shift, here);
      for (let i = 0; i < NODES * 2; i += 2) {
        rope[i] = rope[i]! + there[0]! - here[0]!;
        rope[i + 1] = rope[i + 1]! + there[1]! - here[1]!;
      }
    }
    rope[0] = x;
    rope[1] = y;
    let ux = 0;
    let uy = 0;
    for (let i = 2; i < NODES * 2; i += 2) {
      let dx = rope[i]! - rope[i - 2]!;
      let dy = rope[i + 1]! - rope[i - 1]!;
      let l = Math.hypot(dx, dy) || 1;
      // a spine resists sharp corners
      dx = dx / l + ux * 0.16;
      dy = dy / l + uy * 0.16;
      if (settle) {
        // the current draws the body out along itself
        route.at(this.s - this.#facing * (i / 2) * seg, here);
        dx -= here[2]! * this.#facing * settle;
        dy -= here[3]! * this.#facing * settle;
      }
      l = Math.hypot(dx, dy) || 1;
      ux = dx / l;
      uy = dy / l;
      rope[i] = rope[i - 2]! + ux * seg;
      rope[i + 1] = rope[i - 1]! + uy * seg;
    }
  }

  /** The travelling wave of the stroke, over the shape the rope has. */
  #bend(): void {
    const rope = this.#rope;
    const swing = this.length * (0.4 + 0.75 * this.effort);
    for (let i = 0; i < NODES; i++) {
      const a = Math.max(0, i - 1) * 2;
      const b = Math.min(NODES - 1, i + 1) * 2;
      const tx = rope[b]! - rope[a]!;
      const ty = rope[b + 1]! - rope[a + 1]!;
      const l = Math.hypot(tx, ty) || 1;
      const s = i / (NODES - 1);
      const off = swing * (0.012 + 0.082 * s * s) * Math.sin(this.beat - s * 4.6);
      this.spine[i * 2] = rope[i * 2]! - (ty / l) * off;
      this.spine[i * 2 + 1] = rope[i * 2 + 1]! + (tx / l) * off;
    }
  }
}
