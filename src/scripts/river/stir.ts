/** What the visitor and the fish leave in the water: the hand that parts it and the eddies it sheds. */
import { clamp, damp, smoothstep } from "../clock";
import { EDDIES } from "./water";
import type { Reach } from "./solve";

interface Eddy {
  x: number;
  y: number;
  size: number;
  turn: number;
  age: number;
  life: number;
}

/** Speed of the drift, in pixels per second, in water whose stream is one pixel wide. */
const DRIFT = 9000;

export class Stir {
  /** As the shader takes them. */
  readonly eddies = new Float32Array(EDDIES * 4);
  readonly hand = new Float32Array(4);
  readonly #list: Eddy[] = Array.from({ length: EDDIES }, () => ({
    x: 0,
    y: 0,
    size: 1,
    turn: 0,
    age: 9,
    life: 1,
  }));
  /** The pointer, which the hand in the water follows. */
  #x = 0;
  #y = 0;
  #since = 9;
  #gone = 0;
  #sign = 1;
  #open = 0;

  constructor(readonly narrow: boolean) {
    this.hand[2] = narrow ? 34 : 46;
  }

  /** The pointer is over the page, at page coordinates. */
  move(x: number, y: number): void {
    this.#since = 0;
    this.#x = x;
    this.#y = y;
    if (this.#open < 0.02) {
      this.hand[0] = x;
      this.hand[1] = y;
      this.#gone = 0;
    }
  }

  leave(): void {
    this.#since = 9;
  }

  /** The hand, while it is there. */
  get touching(): boolean {
    return this.#since < 1.4;
  }

  /** Starts an eddy if there is room for one more: taking the place of another would stop that one short. */
  shed(x: number, y: number, turn: number, size: number, life: number): void {
    const free = this.#list.find(({ age, life: end }) => age > end);
    if (free) Object.assign(free, { x, y, turn, size, life, age: 0 });
  }

  /** Water has weight: the hand reaches the pointer a little later, and a quick one parts it less. */
  #follow(step: number): void {
    const x = damp(this.hand[0]!, this.#x, 14, step);
    const y = damp(this.hand[1]!, this.#y, 14, step);
    const dx = x - this.hand[0]!;
    const dy = y - this.hand[1]!;
    const d = Math.hypot(dx, dy);
    const pace = d / step;
    this.hand[0] = x;
    this.hand[1] = y;
    this.#open = damp(
      this.#open,
      this.touching ? 1 / (1 + pace / 700) : 0,
      this.touching ? 7 : 2.6,
      step,
    );
    this.hand[3] = this.#open < 0.004 ? 0 : this.#open;
    this.#gone += d;
    if (this.touching && this.#gone > (this.narrow ? 40 : 70)) {
      this.#gone = 0;
      this.#sign = -this.#sign;
      const out = 16 * this.#sign;
      this.shed(
        x - (dy / d) * out,
        y + (dx / d) * out,
        this.#sign * clamp(0.7 + pace * 0.0009, 0.7, 1.5),
        this.narrow ? 24 : 34,
        3.2,
      );
    }
  }

  step(step: number, reaches: Reach[]): void {
    this.#since += step;
    this.#follow(step);
    this.#list.forEach((eddy, i) => {
      const o = i * 4;
      if (eddy.age > eddy.life) {
        this.eddies[o + 3] = 0;
        return;
      }
      eddy.age += step;
      const reach = reaches.find((r) => eddy.y > r.top && eddy.y < r.bottom);
      if (reach) this.#carry(eddy, reach, step);
      eddy.size += step * 5;
      this.eddies[o] = eddy.x;
      this.eddies[o + 1] = eddy.y;
      this.eddies[o + 2] = eddy.size;
      this.eddies[o + 3] =
        eddy.turn * smoothstep(0, 0.45, eddy.age) * (1 - smoothstep(0.3, 1, eddy.age / eddy.life));
    });
  }

  #carry(eddy: Eddy, { field }: Reach, step: number): void {
    const { psi, columns, rows, grid } = field;
    const i = clamp(Math.round((eddy.x - field.x) / grid), 1, columns - 2);
    const j = clamp(Math.round((eddy.y - field.y) / grid), 1, rows - 2);
    const n = j * columns + i;
    const vx = -(psi[n + columns]! - psi[n - columns]!) / (2 * grid);
    const vy = (psi[n + 1]! - psi[n - 1]!) / (2 * grid);
    const scale = Math.min(DRIFT, 130 / (Math.hypot(vx, vy) || 1));
    eddy.x += vx * scale * step;
    eddy.y += vy * scale * step;
  }
}
