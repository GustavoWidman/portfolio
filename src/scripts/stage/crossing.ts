/**
 * The salmon in the water that rises between two projects. It crosses the window just under
 * the surface while the water comes up, one way and then the other, and turns round when the
 * page is scrolled back.
 */
import { token } from "../art/ink";
import { clamp, damp, mix } from "../clock";
import { drawMarks, MARK, NODES, paintFish } from "../river/fish";
import { cell, NARROW } from "../river/look";
import type { Build } from "../river/fish";
import type { Shore } from "./shore";

/** How deep it swims, in lines of the shore, and how much deeper while it turns. */
const DEPTH = 2.1;
const DIVE = 1.5;

export class Crossing {
  #build: Build = { length: 0, step: 7, size: 1 };
  #font = 14;
  #width = 0;
  #ink = "";
  /** The body as its head pulled it along, and as drawn with the stroke of the tail. */
  readonly #rope = new Float32Array(NODES * 2);
  readonly #spine = new Float32Array(NODES * 2);
  readonly #marks = new Float32Array(200 * MARK);
  /** Middle of the body across the window, its speed, and which way it heads: 1 is right. */
  #x = 0;
  #speed = 0;
  #facing = 1;
  #heading = 1;
  #beat = 0;
  #effort = 0;
  #shore = -1;

  resize(width: number): void {
    const { font } = cell(width);
    this.#width = width;
    this.#font = font;
    this.#build =
      width < NARROW
        ? { length: 118, step: 5.4, size: 0.84 }
        : { length: 172, step: 6.8, size: 0.86 };
    this.#shore = -1;
  }

  colours(): void {
    this.#ink = token("--salmon");
  }

  /** `at` is the share of the way across shore number `index`. */
  swim(index: number, at: number, shore: Shore, time: number, step: number): void {
    const { length } = this.#build;
    const way = index % 2 ? 1 : -1;
    const off = length * 0.6;
    const x = mix(way > 0 ? -off : this.#width + off, way > 0 ? this.#width + off : -off, at);
    const fresh = this.#shore !== index;
    if (fresh) {
      this.#shore = index;
      this.#x = x;
      this.#speed = 0;
      this.#facing = this.#heading = at < 0.5 ? way : -way;
    }
    const speed = (x - this.#x) / step;
    this.#x = x;
    this.#speed = damp(this.#speed, speed, 12, step);
    if (this.#speed * this.#heading < -length * 0.35) this.#heading = -this.#heading;
    this.#facing = clamp(this.#facing + Math.sign(this.#heading - this.#facing) * step * 5, -1, 1);

    const turn = Math.cos(this.#facing * Math.PI * 0.5); // 1 halfway round
    const lead = Math.sin(this.#facing * Math.PI * 0.5) * length * 0.5;
    const rope = this.#rope;
    const seg = length / (NODES - 1);
    rope[0] = x + lead;
    rope[1] = shore.surface(x + lead, time, DEPTH + DIVE * turn);
    for (let i = 1; i < NODES; i++) {
      const o = i * 2;
      if (fresh) {
        rope[o] = rope[0]! - this.#facing * seg * i;
        rope[o + 1] = shore.surface(rope[o]!, time, DEPTH);
      }
      // carried by the swell, and pulled along by what is before it
      rope[o + 1] = damp(rope[o + 1]!, shore.surface(rope[o]!, time, DEPTH), 5, step);
      const dx = rope[o]! - rope[o - 2]!;
      const dy = rope[o + 1]! - rope[o - 1]!;
      const l = Math.hypot(dx, dy) || 1;
      rope[o] = rope[o - 2]! + (dx / l) * seg;
      rope[o + 1] = rope[o - 1]! + (dy / l) * seg;
    }

    const work = clamp(Math.abs(this.#speed) / (length * 4) + turn * 0.5, 0.13, 1);
    this.#effort = damp(this.#effort, work, work > this.#effort ? 9 : 2.2, step);
    this.#beat += step * (2.3 + 17 * this.#effort);
    const swing = length * (0.4 + 0.75 * this.#effort);
    for (let i = 0; i < NODES; i++) {
      const a = Math.max(0, i - 1) * 2;
      const b = Math.min(NODES - 1, i + 1) * 2;
      const tx = rope[b]! - rope[a]!;
      const ty = rope[b + 1]! - rope[a + 1]!;
      const l = Math.hypot(tx, ty) || 1;
      const s = i / (NODES - 1);
      const aside = swing * (0.012 + 0.082 * s * s) * Math.sin(this.#beat - s * 4.6);
      this.#spine[i * 2] = rope[i * 2]! - (ty / l) * aside;
      this.#spine[i * 2 + 1] = rope[i * 2 + 1]! + (tx / l) * aside;
    }
  }

  /** Whether the body takes the place of the water here. */
  covers(x: number, y: number): boolean {
    const spine = this.#spine;
    const room = this.#build.length * 0.085;
    if (Math.abs(x - this.#x) > this.#build.length * 0.7) return false;
    for (let i = 0; i < NODES - 2; i++) {
      if (Math.hypot(spine[i * 2]! - x, spine[i * 2 + 1]! - y) < room * (i > 8 ? 0.6 : 1))
        return true;
    }
    return false;
  }

  draw(to: CanvasRenderingContext2D, family: string): void {
    const count = paintFish(this.#spine, this.#build, this.#marks);
    drawMarks(to, this.#marks, count, { size: this.#font, family }, () => this.#ink);
  }
}
