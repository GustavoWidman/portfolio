/** Resolves when the page has a moment to spare. */
export function spare(): Promise<void> {
  return new Promise((resolve) => {
    if ("requestIdleCallback" in window) requestIdleCallback(() => resolve(), { timeout: 400 });
    else setTimeout(resolve, 60);
  });
}

/** What the browser still has to draw for the page, in milliseconds. */
let owed = 0;

/**
 * Notes calls on a 2D canvas. They cost next to nothing here: Safari carries them out in another
 * process, and gives the page no frame while that is behind.
 */
export function owe(calls: number): void {
  owed += calls * 0.02;
}

/** The time with what is owed on top, so that drawing is sliced like any other long work. */
const worked = (): number => performance.now() + owed;

/** Resolves on the next frame; a hidden tab has none. */
const frame = (): Promise<unknown> =>
  new Promise((resolve) =>
    document.hidden ? setTimeout(resolve) : requestAnimationFrame(resolve),
  );

/** Resolves once the next frame has been drawn. */
const drawn = (): Promise<unknown> =>
  frame().then(() => new Promise((resolve) => setTimeout(resolve)));

export type Breathe = () => Promise<void> | undefined;

/** `await breathe()` in a loop goes on at once until a slice has lasted `ms`, then lets `wait` pass. */
function slices(ms: number, wait: () => Promise<unknown>): Breathe {
  let since = worked();
  return () => {
    if (worked() - since < ms) return undefined;
    return wait().then(() => {
      since = worked();
    });
  };
}

/** For long preparation: between two slices the page draws and answers. */
export const breather = (): Breathe => slices(5, drawn);

/**
 * For colours made while the theme fades: larger slices, so the picture has them before the new
 * one is bright enough to tell.
 */
export const brisk = (): Breathe => slices(11, frame);

/** For work nobody waits for: each slice begins when the page is idle. */
export const idler = (): Breathe => slices(4, spare);
