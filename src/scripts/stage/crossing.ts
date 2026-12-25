/**
 * The salmon in the water that rises between two projects. It crosses the window just under
 * the surface while the water comes up, one way and then the other. The scroll says where it
 * should be, and it swims there: beside a slow scroll it keeps up exactly, behind a fast one
 * it sprints, and when the page goes back it turns round.
 */
import { clamp, damp, mix, smoothstep } from "../clock";
import { Chain } from "../river/chain";
import { MARK, MARKS, NODES, paintFish } from "../river/fish";
import { cell, NARROW } from "../river/look";
import type { Build } from "../river/fish";
import type { Shore } from "./shore";

/** How deep it swims, in lines of the shore, and how much deeper while it turns. */
const DEPTH = 2.1;
const DIVE = 1.2;
/** Its body lies nearly level with the eye, so a turn looks this much flatter. */
const FLAT = 0.5;
/** The fastest it swims, in body lengths per second, and how fast it gets there. */
const SPEED = 7.5;
const PUSH = 45;
/** Seconds without water after which it comes in from the edge again. */
const GONE = 0.15;

export class Crossing {
  #build: Build = { length: 0, step: 7, size: 1 };
  #font = 14;
  #width = 0;
  readonly #body = new Chain();
  /** Its characters as `paint` leaves them, `MARK` numbers each. */
  readonly marks = new Float32Array(MARKS * MARK);
  /** The water under every point of the body, which carries it up and down. */
  readonly #swell = new Float32Array(NODES);
  /** Where the body is across the window, its speed, and which way it heads: 1 is right. */
  #x = 0;
  #speed = 0;
  #facing = 1;
  /** Where the scroll wants it, and how fast that moves. */
  #aim = 0;
  #pace = 0;
  #beat = 0;
  #effort = 0;
  #shore = -1;
  #seen = 0;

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

  /** `at` is the share of the way across shore number `index`. */
  swim(index: number, at: number, shore: Shore, time: number, step: number): void {
    const { length } = this.#build;
    const body = this.#body;
    const way = index % 2 ? 1 : -1;
    const off = length * 0.65;
    const from = way > 0 ? -off : this.#width + off;
    const to = this.#width - from;
    const aim = mix(from, to, at);
    const fresh = this.#shore !== index || time - this.#seen > GONE;
    this.#seen = time;
    if (fresh) {
      this.#shore = index;
      this.#x = at < 0.5 ? from : to;
      this.#aim = aim;
      this.#speed = this.#pace = 0;
      this.#facing = this.#x < 0 ? 1 : -1;
      body.straighten(this.#facing > 0 ? 0 : Math.PI);
    }
    if (step <= 0) return;

    const most = length * SPEED;
    this.#pace = damp(this.#pace, clamp((aim - this.#aim) / step, -most, most), 24, step);
    this.#aim = aim;
    const slices = Math.ceil(step * 110 - 1e-6);
    const dt = step / slices;
    for (let k = slices - 1; k >= 0; k--) {
      const left = aim - this.#pace * dt * k - this.#x;
      const reach = Math.sqrt(length * PUSH * Math.abs(left)) * 0.9;
      // Still short of a place that is coming back, it turns at once instead of going to meet it.
      const met = this.#pace * left < 0 && Math.abs(left) > length * 0.5;
      const chase = met ? 1 - smoothstep(length * 0.5, length * 2, Math.abs(this.#pace)) : 1;
      let speed = this.#pace + clamp(left * 9, -reach, reach) * chase;
      if (speed * this.#facing < -length * 0.35) this.#facing = -this.#facing;
      // It does not swim backwards: until it has turned it only drifts.
      const pointed = Math.cos(body.middle) * Math.sign(speed);
      speed = clamp(speed, -most, most) * mix(0.18, 1, smoothstep(-0.3, 0.5, pointed));
      const push = clamp((speed - this.#speed) * 18, -length * PUSH, length * PUSH);
      this.#speed += push * dt;
      this.#x += this.#speed * dt;
      // the head goes round through the deeper water
      body.steer(this.#facing > 0 ? 0 : Math.PI, 5.8, Math.cos(body.heading) > 0 ? 1 : -1, dt);
      body.follow(clamp(Math.abs(this.#speed) / length, 1, SPEED), dt);
    }

    body.hang(this.#x, 0, length, FLAT);
    const { rope } = body;
    const deep = DEPTH + DIVE * Math.abs(Math.sin(body.middle));
    for (let i = 0; i < NODES; i++) {
      const water = shore.surface(rope[i * 2]!, time, deep);
      this.#swell[i] = fresh ? water : damp(this.#swell[i]!, water, 5, step);
      rope[i * 2 + 1]! += this.#swell[i]!;
    }

    const work = clamp(Math.abs(this.#speed) / (length * 4) + Math.abs(body.spin) * 0.08, 0.13);
    this.#effort = damp(this.#effort, work, work > this.#effort ? 9 : 2.2, step);
    this.#beat += step * (2.3 + 17 * this.#effort);
    body.stroke(length, this.#effort, this.#beat);
  }

  /** Whether the body takes the place of the water here. */
  covers(x: number, y: number): boolean {
    const { spine } = this.#body;
    const room = this.#build.length * 0.085;
    if (Math.abs(x - this.#x) > this.#build.length * 0.7) return false;
    for (let i = 0; i < NODES - 2; i++) {
      if (Math.hypot(spine[i * 2]! - x, spine[i * 2 + 1]! - y) < room * (i > 8 ? 0.6 : 1))
        return true;
    }
    return false;
  }

  /** Size of its characters, in CSS pixels. */
  get font(): number {
    return this.#font;
  }

  /** Lists its characters in `marks` and says how many there are. */
  paint(): number {
    return paintFish(this.#body.spine, this.#build, this.marks);
  }
}
