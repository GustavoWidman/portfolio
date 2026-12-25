/**
 * One animation frame loop for the whole page. Modules subscribe with `onFrame`; the loop
 * sleeps while nobody is subscribed. Time is in seconds and a step never exceeds 1/20 s, so
 * a tab that slept does not jump. Subscribers run in `order`, scrolling first.
 */
type Frame = (time: number, step: number) => void;

const frames: { order: number; run: Frame }[] = [];
let last = 0;
let request = 0;

function tick(now: number): void {
  request = 0;
  const step = Math.min(0.05, last ? (now - last) / 1000 : 1 / 60);
  last = now;
  for (const frame of frames.slice()) frame.run(now / 1000, step);
  if (frames.length) request ||= requestAnimationFrame(tick);
  else last = 0;
}

/** Calls `run` every frame until the returned function is called. */
export function onFrame(run: Frame, order = 1): () => void {
  const entry = { order, run };
  frames.push(entry);
  frames.sort((a, b) => a.order - b.order);
  request ||= requestAnimationFrame(tick);
  return () => {
    const index = frames.indexOf(entry);
    if (index >= 0) frames.splice(index, 1);
  };
}

/** Moves `value` towards `target`, the same distance per second at any frame rate. */
export function damp(value: number, target: number, rate: number, step: number): number {
  return target + (value - target) * Math.exp(-rate * step);
}

export const clamp = (x: number, low = 0, high = 1): number => Math.min(high, Math.max(low, x));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
