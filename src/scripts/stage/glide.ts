/**
 * Where a page that a finger turns is in this frame.
 *
 * A phone scrolls without asking the script and tells it afterwards. While Safari folds its bar
 * away or brings it back, on the first swipe and on every one that turns round, it does so only
 * nine times a second, and water that follows those reports moves in jerks. Between two of them
 * the place is worked out: under a finger it is the last one and how far the finger has gone
 * since, and a page that was let go comes to rest at a stop in a way that is known.
 */

/** Seconds in which a page on its way to a stop leaves all but a third of the way behind, on iOS. */
const REST = 0.0995;
/** Reports that come closer than this, in seconds, come in every frame and need no help. */
const OFTEN = 0.04;
/** Seconds without a report after which the page is where it was last said to be. */
const PATIENCE = 0.25;
/** Seconds in which most of a wrong guess wears off, instead of being seen as a jump. */
const FORGIVES = 0.06;
/** A finger that leaves faster than this, in pixels per second, turns the page whatever is left. */
const FLICK = 600;
/** One that leaves slower than this lets the page go to the nearest stop. */
const RESTS = 150;
/**
 * Seconds after which the way a page has gone since it was let go tells which stop it goes to.
 * Before that a report may still be about the time under the finger.
 */
const TELLS = 0.08;
/** Milliseconds after which the last move of a finger says nothing about how fast it is. */
const HELD = 80;

/** Where a page is that set out `from` a place for the stop `to` so many seconds ago. */
const nearing = (to: number, from: number, seconds: number): number =>
  to + (from - to) * Math.exp(-seconds / REST);

export class Glide {
  /** The last report, and the seconds since. */
  #told = NaN;
  #since = 0;
  /** Where the page was `#run` seconds ago, and the stop it is on its way to, once that is known. */
  #from = 0;
  #run = 0;
  #to: number | undefined;
  /** How far beside the place worked out the page is shown. */
  #off = 0;
  #finger: number | undefined;
  /** Where the finger was at the last report, and whether there was one since it came down. */
  #mark = 0;
  #follows = false;
  /** Pixels per second the finger drives the page, and when it last moved. */
  #speed = 0;
  #moved = 0;
  /** Let go by a finger and not at rest yet; where that was, and the seconds since. */
  #loose = false;
  #left = 0;
  #gone = 0;
  /** The way between two stops; 0 where nothing stops the page. */
  #step = 0;

  /** A finger comes down at `y`, `time` in milliseconds. */
  hold(y: number, time: number): void {
    this.#from = this.#place();
    this.#to = undefined;
    this.#finger = this.#mark = y;
    this.#follows = this.#loose = false;
    this.#speed = 0;
    this.#moved = time;
  }

  drag(y: number, time: number): void {
    if (this.#finger === undefined) return;
    const took = (time - this.#moved) / 1000;
    if (took > 0) {
      const speed = (this.#finger - y) / took;
      this.#speed += (speed - this.#speed) * (1 - Math.exp(-took * 40));
      this.#moved = time;
    }
    this.#finger = y;
  }

  release(time: number): void {
    if (this.#finger === undefined) return;
    this.#from = this.#left = this.#place();
    this.#run = this.#gone = 0;
    this.#finger = undefined;
    this.#loose = this.#step > 0;
    if (time - this.#moved > HELD) this.#speed = 0;
    if (this.#loose && this.#follows) this.#to = this.#guess();
  }

  /** Forgets everything, for a page that was put somewhere else. */
  reset(): void {
    this.#told = NaN;
    this.#to = this.#finger = undefined;
    this.#loose = false;
  }

  /**
   * `told` is the place the script is told now, in pixels from a stop, `elapsed` seconds after the
   * last time, and `step` the way between two stops, or 0 where the page may rest anywhere.
   */
  read(told: number, elapsed: number, step: number): number {
    this.#since += elapsed;
    this.#run += elapsed;
    this.#gone += elapsed;
    this.#off *= Math.exp(-elapsed / FORGIVES);
    this.#step = step;
    // Past the last stop nothing holds the page any more, wherever it was on its way to.
    if (!step) this.#loose = false;
    const way = told - this.#told;
    if (way !== 0) this.#hear(told, Math.abs(way) < (step || innerHeight));
    else if (this.#since > PATIENCE) {
      this.#loose = false;
      this.#settle(told, undefined, this.#place() + this.#off);
    }
    return this.#place() + this.#off;
  }

  /** Takes in a report, of a page that was scrolled there or put there. */
  #hear(told: number, scrolled: boolean): void {
    const often = this.#since < OFTEN;
    const off = this.#off;
    const shown = this.#place() + off;
    let to: number | undefined;
    if (!scrolled) this.#loose = false;
    if (this.#loose && !this.#follows) {
      // The first report of a flick may come when the finger has left already.
      this.#from = this.#left = told;
      this.#gone = 0;
      to = this.#guess();
    } else if (this.#loose) to = this.#gone < TELLS ? this.#to : this.#judge(told);
    this.#follows = true;
    this.#settle(told, to, shown);
    if (!scrolled) this.#off = 0;
    else if (often) this.#off = off;
    this.#told = told;
    this.#since = 0;
  }

  /** The page is at `told` now and goes on `to` a stop, and is still shown where it was `shown`. */
  #settle(told: number, to: number | undefined, shown: number): void {
    this.#from = told;
    this.#to = to;
    this.#run = 0;
    this.#mark = this.#finger ?? 0;
    this.#off = shown - this.#place();
  }

  /** The stop before (-1) or after (1) a place; a page at a stop stays there. */
  #stop(place: number, way: number): number {
    const step = this.#step;
    return (way > 0 ? Math.ceil((place - 1) / step) : Math.floor((place + 1) / step)) * step;
  }

  /** The stop a page goes to that a finger has just let go of, if that can be said. */
  #guess(): number | undefined {
    const speed = Math.abs(this.#speed);
    const nearest = Math.round(this.#from / this.#step) * this.#step;
    if (speed < RESTS) return nearest;
    const next = this.#stop(this.#from, this.#speed);
    // Between the two it is up to the browser, unless they agree.
    return speed > FLICK || next === nearest ? next : undefined;
  }

  /** Of the stops around `told`, the one that a page on its way there would be nearer to it. */
  #judge(told: number): number {
    const [before, after] = [this.#stop(told, -1), this.#stop(told, 1)];
    const miss = (to: number): number => Math.abs(told - nearing(to, this.#left, this.#gone));
    return miss(before) < miss(after) ? before : after;
  }

  #place(): number {
    if (this.#finger !== undefined && this.#follows) return this.#from + this.#mark - this.#finger;
    return this.#to === undefined ? this.#from : nearing(this.#to, this.#from, this.#run);
  }
}
