/** How long a reading stays after the finger that made it has left: it covered what it read. */
const LINGER_MS = 2600;
/** How far a finger moves sideways before it reads instead of scrolls. */
const SIDEWAYS = 8;

/**
 * Reads a chart with a pointer: `read` wherever a mouse is, and where a finger taps or moves
 * sideways, so a swipe that scrolls the page reads nothing. `leave` when the pointer is gone.
 */
export function trace(
  target: HTMLElement,
  read: (event: PointerEvent) => void,
  leave: () => void,
  signal: AbortSignal,
): void {
  let leaving = 0;
  let from = 0;
  let reading = false;
  const point = (event: PointerEvent): void => {
    clearTimeout(leaving);
    read(event);
  };
  target.addEventListener("pointerdown", (event) => {
    from = event.clientX;
    reading = event.pointerType === "mouse";
  });
  target.addEventListener("pointermove", (event) => {
    reading ||= event.pointerType === "mouse" || Math.abs(event.clientX - from) > SIDEWAYS;
    if (reading) point(event);
  });
  target.addEventListener("pointerup", point);
  target.addEventListener("pointerleave", (event) => {
    clearTimeout(leaving);
    leaving = window.setTimeout(leave, event.pointerType === "mouse" ? 0 : LINGER_MS);
  });
  signal.addEventListener("abort", () => clearTimeout(leaving), { once: true });
}
