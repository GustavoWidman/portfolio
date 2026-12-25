/** A picture that only drifts looks the same at this many frames a second as at twice that. */
const ENOUGH = 1 / 75;

/**
 * Whether a frame is worth drawing. `busy` says that something is moving fast; otherwise a
 * screen of 120 Hz gets every other frame. A frame without a step was asked for and is drawn.
 */
export function pace(): (time: number, step: number, busy: boolean) => boolean {
  let last = -1;
  return (time, step, busy) => {
    if (!busy && step && time - last < ENOUGH) return false;
    last = time;
    return true;
  };
}
