/**
 * The body of a swimming salmon: a chain of directions behind its head. The head turns only so
 * fast, every part behind it takes up the direction of the part before it as the water runs
 * past, and the body hangs on a point behind the gills that is moved from outside. So however
 * it is steered, no part of it can jump, stretch or break.
 */
import { clamp } from "../clock";
import { NODES } from "./fish";

const PARTS = NODES - 1;
/** The point the body turns about, a little more than a third of the way back. */
const MIDDLE = 5;
/** Its distance from the nose, in body lengths. */
export const LEAD = MIDDLE / PARTS;
/** The most two neighbouring parts bend against each other. */
const BEND = 0.34;
const ROUND = Math.PI * 2;

/** The way from one direction to another, the short way round. */
export const between = (from: number, to: number): number =>
  to - from - Math.round((to - from) / ROUND) * ROUND;

export class Chain {
  /** The spine without the stroke of the tail, and as drawn: x and y, nose first. */
  readonly rope = new Float32Array(NODES * 2);
  readonly spine = new Float32Array(NODES * 2);
  /** Direction of every part, head first. They run on past a full circle. */
  readonly way = new Float64Array(PARTS);
  /** How fast the head turns, in radians per second. */
  spin = 0;
  #side = 0;

  get heading(): number {
    return this.way[0]!;
  }

  /** The direction of the body where it hangs. */
  get middle(): number {
    return this.way[MIDDLE]!;
  }

  straighten(heading: number): void {
    this.way.fill(heading);
    this.spin = this.#side = 0;
  }

  /**
   * Turns the head towards a direction, at most `most` radians per second. Once it goes round
   * by one side it does not change its mind; `side` is the one to take when both are as far.
   */
  steer(to: number, most: number, side: number, step: number): void {
    let left = between(this.way[0]!, to);
    if (Math.abs(left) < 1.9) this.#side = 0;
    else {
      this.#side ||= Math.abs(left) > 2.5 ? side : Math.sign(left);
      if (left * this.#side < 0) left += ROUND * this.#side;
    }
    const spin = clamp(left * 7, -most, most);
    this.spin += clamp((spin - this.spin) * (1 - Math.exp(-18 * step)), -70 * step, 70 * step);
    this.way[0]! += this.spin * step;
  }

  /** Lets the body follow its head through water that passes at `pace` body lengths per second. */
  follow(pace: number, step: number): void {
    const { way } = this;
    // a tight turn runs down the body fast enough not to fold it
    const share = 1 - Math.exp(-Math.max(pace, Math.abs(this.spin) / 2.1) * PARTS * step);
    for (let i = 1; i < PARTS; i++) {
      const before = way[i - 1]!;
      const next = way[i]! + (before - way[i]!) * share;
      way[i] = clamp(next, before - BEND, before + BEND);
    }
    if (Math.abs(way[0]!) > 40) {
      const turns = Math.round(way[0]! / ROUND) * ROUND;
      for (let i = 0; i < PARTS; i++) way[i]! -= turns;
    }
  }

  /** No two neighbouring parts bend against each other more than a body can. */
  ease(): void {
    const { way } = this;
    for (let i = 1; i < PARTS; i++) {
      const before = way[i - 1]!;
      way[i] = clamp(before + between(before, way[i]!), before - BEND, before + BEND);
    }
  }

  /** Lays the chain out from the point it hangs on; `flat` shortens it up and down. */
  hang(x: number, y: number, length: number, flat = 1): void {
    const { rope, way } = this;
    const part = length / PARTS;
    rope[MIDDLE * 2] = x;
    rope[MIDDLE * 2 + 1] = y;
    let px = x;
    let py = y;
    for (let i = MIDDLE - 1; i >= 0; i--) {
      rope[i * 2] = px += Math.cos(way[i]!) * part;
      rope[i * 2 + 1] = py += Math.sin(way[i]!) * part * flat;
    }
    px = x;
    py = y;
    for (let i = MIDDLE; i < PARTS; i++) {
      rope[i * 2 + 2] = px -= Math.cos(way[i]!) * part;
      rope[i * 2 + 3] = py -= Math.sin(way[i]!) * part * flat;
    }
  }

  /** The travelling wave of the stroke, over the shape the rope has, `down` pixels lower. */
  stroke(length: number, effort: number, beat: number, down = 0): void {
    const { rope, spine } = this;
    const swing = length * (0.4 + 0.75 * effort);
    for (let i = 0; i < NODES; i++) {
      const a = Math.max(0, i - 1) * 2;
      const b = Math.min(NODES - 1, i + 1) * 2;
      const tx = rope[b]! - rope[a]!;
      const ty = rope[b + 1]! - rope[a + 1]!;
      const l = Math.hypot(tx, ty) || 1;
      const s = i / PARTS;
      const off = swing * (0.012 + 0.082 * s * s) * Math.sin(beat - s * 4.6);
      spine[i * 2] = rope[i * 2]! - (ty / l) * off;
      spine[i * 2 + 1] = rope[i * 2 + 1]! + (tx / l) * off + down;
    }
  }
}
