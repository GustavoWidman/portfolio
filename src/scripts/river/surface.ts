/**
 * How the salmon goes under and comes up: nose first, at the pace it swims, so that the surface
 * runs down its body from the nose to the tail.
 */
import { SOFT } from "./fish";
import type { Above } from "./fish";

export class Surface {
  /** The part of the body that is above the water, from the nose (0) to the tail (1). */
  readonly above: Above = [-1, 2];
  /** Whether it is on its way in or out, and how much of its body is through. */
  going: "in" | "out" | undefined;
  through = 0;

  /** Its nose goes through. */
  pierce(way: "in" | "out"): void {
    this.going = way;
    this.through = 0;
    this.pass(0);
  }

  /** `by` body lengths further. Says whether all of it is through. */
  pass(by: number): boolean {
    this.through = Math.min(1, this.through + by);
    const at = this.through * (1 + SOFT) - SOFT / 2;
    this.above[0] = this.going === "in" ? at : -1;
    this.above[1] = this.going === "in" ? 2 : at;
    return this.through === 1;
  }

  /** All of it is above the water. */
  clear(): void {
    this.going = undefined;
    this.through = 0;
    this.above[0] = -1;
    this.above[1] = 2;
  }
}
