/** A critically damped spring: no overshoot, and a new target mid-way keeps the speed. */
export class Spring {
  value: number;
  target: number;
  #speed = 0;

  constructor(value = 0) {
    this.value = this.target = value;
  }

  snap(value = this.target): void {
    this.value = this.target = value;
    this.#speed = 0;
  }

  /** It has arrived. */
  get still(): boolean {
    return this.value === this.target && !this.#speed;
  }

  /** `rate` 9 settles in about 0.7 s. */
  step(seconds: number, rate = 9): void {
    if (this.still) return;
    const off = this.value - this.target;
    const push = (this.#speed + rate * off) * seconds;
    const left = Math.exp(-rate * seconds);
    this.value = this.target + (off + push) * left;
    this.#speed = (this.#speed - rate * push) * left;
    if (Math.abs(this.value - this.target) + Math.abs(this.#speed) < 0.001) this.snap();
  }
}
