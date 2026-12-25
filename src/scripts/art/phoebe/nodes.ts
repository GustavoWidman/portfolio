import type { PhoebeWords } from "../../../data/phoebe-words";

export type Saying = Exclude<keyof PhoebeWords, "count">;
export type Values = Record<"dead" | "teller" | "up" | "all", number>;

export interface Node {
  up: boolean;
  /** The shadow over the moon: 0 clear, 1 covered, on to 2 as it leaves by the other side. */
  shade: number;
  /** How much of the copy it holds, 0 to 1. */
  copy: number;
}

/** A page on its way from the node that noticed: `at` goes from 0 to 1. */
export interface Page {
  dead: number;
  teller: number;
  at: number;
}

const COVER = 1.7;
const TRAVEL = 1.15;
const QUIET = 6;

/**
 * The rules of the ring: a node that goes down is noticed by the others, and the nearest one
 * still up tells. The rest keep everything. With nobody up, nobody tells.
 */
export class Nodes {
  readonly nodes: Node[];
  page: Page | undefined;
  private readonly unseen: number[] = [];
  private quiet = 0;
  private played = false;
  private next = 4.2;
  private turn = 1;

  constructor(
    count: number,
    private readonly say: (key: Saying, values: Values, aloud: boolean) => void,
  ) {
    this.nodes = Array.from({ length: count }, () => ({ up: true, shade: 0, copy: 1 }));
    this.tell("whole");
  }

  get up(): number {
    let count = 0;
    for (const node of this.nodes) if (node.up) count++;
    return count;
  }

  private tell(key: Saying, dead = 0, teller = 0): void {
    this.quiet = 0;
    this.say(
      key,
      { dead: dead + 1, teller: teller + 1, up: this.up, all: this.nodes.length },
      this.played,
    );
  }

  toggle(i: number, byHand = true): void {
    if (byHand) this.played = true;
    const node = this.nodes[i]!;
    node.up = !node.up;
    this.quiet = 0;
    if (node.up) {
      const seen = this.unseen.indexOf(i);
      if (seen >= 0) this.unseen.splice(seen, 1);
      if (this.page?.dead === i) this.page = undefined;
      this.tell(this.up === 1 ? "single" : "back", i);
    } else {
      this.unseen.push(i);
      if (this.page?.teller === i) {
        this.unseen.unshift(this.page.dead);
        this.page = undefined;
      }
    }
  }

  /** The nearest node still up, looking both ways round the ring. */
  private nearest(i: number): number {
    const all = this.nodes.length;
    for (let k = 1; k <= all / 2; k++)
      for (const j of [(i + k) % all, (i - k + all) % all]) if (this.nodes[j]!.up) return j;
    return -1;
  }

  step(dt: number): void {
    this.nodes.forEach((node) => {
      if (!node.up) {
        // A shadow still leaving turns back the way it came.
        if (node.shade > 1) node.shade = 2 - node.shade;
        node.shade = Math.min(1, node.shade + dt / COVER);
        if (node.shade === 1) node.copy = 0;
      } else if (node.shade) {
        if (node.shade < 1 && node.copy === 1) node.shade = Math.max(0, node.shade - dt / COVER);
        else {
          node.shade = Math.max(1, node.shade) + dt / COVER;
          if (node.shade >= 2) node.shade = 0;
        }
      }
      if (node.up && (node.shade === 0 || node.shade > 1.45))
        node.copy = Math.min(1, node.copy + dt / 2.2);
    });
    this.notice(dt);
    this.quiet += dt;
    if (this.quiet > QUIET && !this.page && !this.unseen.length && this.up) {
      this.tell(this.up === this.nodes.length ? "whole" : this.up === 1 ? "one" : "some");
      this.quiet = -1e9;
    }
    if (!this.played) this.play(dt);
  }

  private notice(dt: number): void {
    if (this.page) {
      this.page.at += dt / TRAVEL;
      if (this.page.at < 1) return;
      this.tell(this.up === 1 ? "alone" : "down", this.page.dead, this.page.teller);
      this.page = undefined;
      return;
    }
    const dead = this.unseen[0];
    // Two pages never overlap: the first gets time to be read.
    if (
      dead === undefined ||
      this.nodes[dead]!.shade < 1 ||
      (this.quiet < 1.4 && this.unseen.length > 1)
    )
      return;
    this.unseen.shift();
    const teller = this.nearest(dead);
    if (teller >= 0) this.page = { dead, teller, at: 0 };
    else {
      this.unseen.length = 0;
      this.tell("last");
    }
  }

  /** Until the visitor plays, one node after another goes down for a while. */
  private play(dt: number): void {
    if ((this.next -= dt) > 0) return;
    const i = (this.turn * 2) % this.nodes.length;
    const down = this.nodes.findIndex((node) => !node.up);
    if (down >= 0) {
      this.toggle(down, false);
      this.turn++;
      this.next = 9;
    } else {
      this.toggle(i, false);
      this.next = 8;
    }
  }

  /** Runs what is under way to its end at once, for a press on a page without motion. */
  finish(): void {
    this.played = true;
    for (let i = 0; i < 100; i++) this.step(0.05);
  }

  /** One frame that tells the story, for a page without motion. */
  pose(): void {
    this.toggle(2, false);
    this.finish();
    this.played = false;
  }
}
