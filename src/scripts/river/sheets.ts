/**
 * The two canvases of the river. They lie on the page, one below the other, and scroll with it.
 *
 * Safari shows a picture drawn with WebGL up to a fifth of a second after a style that was set
 * together with it. A canvas that is moved while somebody sees it would hold its old picture in
 * the wrong place for as long. So these two take turns: the one the window has left goes ahead
 * of it, and nobody sees either of them move.
 */
import { Turns } from "./turns";
import { Water } from "./water";
import type { Cell, Inks } from "./look";
import type { Reach } from "./solve";
import type { Load, Scene } from "./water";

/** A canvas is drawn from this far outside of the window on, in pixels. */
const NEAR = 240;
/** So far from its place the hand, an eddy or the salmon may push a character. */
const SPILL = 90;

export class Sheets {
  readonly waters: [Water, Water];
  turns = new Turns(1);
  readonly #lies = [Number.NaN, Number.NaN];

  /** Throws when the browser has no WebGL2. */
  constructor(canvases: readonly HTMLCanvasElement[]) {
    this.waters = [new Water(canvases[0]!), new Water(canvases[1]!)];
  }

  /** The size of each, in CSS pixels, and the characters they draw with. */
  fit(width: number, tall: number, cell: Cell, family: string, dpr: number): void {
    this.turns = new Turns(tall);
    this.#lies.fill(Number.NaN);
    for (const water of this.waters) {
      water.size(width, tall, dpr);
      water.glyphs(cell, family, dpr);
    }
  }

  colours(inks: Inks): void {
    for (const water of this.waters) water.colours(inks);
  }

  /** The water of a reach, on the graphics card for each of them. */
  load(reach: Reach): Load[] {
    return this.waters.map((water) => water.load(reach));
  }

  drop(loads: Load[]): void {
    this.waters.forEach((water, i) => water.drop(loads[i]!));
  }

  /** Compiles the rapids, before anybody waits for them. */
  prepare(): void {
    for (const water of this.waters) water.prepare();
  }

  /**
   * Lays them for the window and has `paint` draw what is on each: characters that lie between
   * two heights of the page. One that nobody is near keeps its last picture.
   */
  draw(
    scene: Scene,
    { here, screen, pace, margin }: Record<"here" | "screen" | "pace" | "margin", number>,
    paint: (water: Water, index: number, from: number, to: number) => void,
  ): void {
    const { turns } = this;
    turns.follow(here, screen, pace);
    const { tall, tops } = turns;
    this.waters.forEach((water, i) => {
      const top = tops[i]!;
      const moved = this.#lies[i] !== top;
      if (moved) {
        this.#lies[i] = top;
        water.canvas.style.transform = `translate3d(0,${top}px,0)`;
      }
      const near = top < here + screen + NEAR && top + tall > here - NEAR;
      if (!near && !moved) return;
      scene.top = top;
      water.begin(scene);
      paint(
        water,
        i,
        Math.max(top - SPILL, near ? here - margin : top - SPILL),
        Math.min(top + tall + SPILL, near ? here + screen + margin : top + tall + SPILL),
      );
    });
  }
}
