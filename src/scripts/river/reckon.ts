/**
 * Where a page that glides on after a finger let go of it is in this frame.
 *
 * A phone scrolls without asking the script. While the finger is down iOS tells the script in
 * every frame, but then only every tenth of a second, and a fish kept in its place by that
 * number alone stands still and leaps. Between two reports the place is reckoned from the last
 * one, the speed since the one before and how such a page slows down.
 */

/** Seconds in which a page let go loses all but a third of its speed, on iOS. */
const GLIDE = 0.5;
/** Seconds without a report after which the page has come to a stop. */
const PATIENCE = 0.17;
/** Reports that come further apart are late; the speed between two that do not is uneven. */
const LATE = 0.04;
/** What goes faster, in pixels per second, was not scrolled but put there. */
const MOST = 9000;

export class Reckoner {
  /** The place last reported, when that was, and the speed there. */
  #told = 0;
  #since = 0;
  #speed = 0;

  /** `told` is what the script is told now, `step` seconds after the last time. */
  read(told: number, step: number, loose: boolean): number {
    this.#since += step;
    const since = this.#since;
    if (told !== this.#told) {
      const speed = (told - this.#told) / since;
      if (Math.abs(speed) > MOST) this.#speed = 0;
      else if (since > LATE) this.#speed = speed * Math.exp(-since / (2 * GLIDE));
      else this.#speed += (speed - this.#speed) * (1 - Math.exp(-since * 40));
      this.#told = told;
      this.#since = 0;
      return told;
    }
    if (!loose) return told;
    const gone = this.#speed * GLIDE * (1 - Math.exp(-since / GLIDE));
    return told + gone * Math.exp(-14 * Math.max(0, since - PATIENCE));
  }
}
