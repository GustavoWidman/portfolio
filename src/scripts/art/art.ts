/**
 * The contract of a piece of art and the host that runs them.
 *
 * A piece is a folder `src/scripts/art/<name>/` whose `index.ts` exports `mount`. It draws
 * inside the element `[data-art="<name>"]`, whose markup (`src/components/art/<Name>.astro`)
 * already shows the facts without a script. The host loads a piece when it, or the stage it is
 * on, comes within a screen of the window, calls it only while it is visible, and never while
 * motion is off, except once to draw a still picture.
 */
import { onFrame } from "../clock";
import { calm, onCalm } from "../motion";
import { resolveTheme } from "../features/theme";

export interface ArtEnv {
  dark: boolean;
  /** Motion is off: draw the resting picture, no loops. */
  calm: boolean;
  /** The main pointer is a finger. */
  touch: boolean;
  lang: "en" | "pt";
  /** Draws one frame soon, for a change made while motion is off (a press, new data). */
  redraw(): void;
}

export interface Art {
  /** Size of the root in CSS pixels, before the first frame and on every change. */
  resize?(width: number, height: number, dpr: number): void;
  /**
   * One frame, in seconds. `shown` goes from 0 to 1 as the piece arrives and back to 0 as it
   * leaves, driven by the scroll inside the stage; 1 is the piece at rest.
   */
  frame?(time: number, step: number, shown: number): void;
  /** Colours changed; `env.dark` is already the new value. */
  theme?(dark: boolean): void;
}

export type MountArt = (root: HTMLElement, env: ArtEnv) => Art | Promise<Art>;

const PIECES = import.meta.glob<{ mount: MountArt }>("./*/index.ts");
const shownBy = new WeakMap<Element, number>();

/** The stage tells how much of a panel has arrived. */
export function setShown(panel: Element, shown: number): void {
  shownBy.set(panel, shown);
}

/** Runs a mounted piece until the returned function is called. */
function run(root: HTMLElement, art: Art, env: ArtEnv): () => void {
  let over = false;
  const panel = root.closest("[data-panel]");
  let stop: (() => void) | undefined;
  let visible = false;
  let arrived = 0;
  let queued = false;

  const draw = (time: number, step: number): void => {
    let shown = 1;
    if (!env.calm) {
      if (panel && shownBy.has(panel)) shown = shownBy.get(panel) ?? 1;
      else shown = arrived = Math.min(1, arrived + step * 1.2);
    }
    if (shown > 0.001 || env.calm) art.frame?.(time, step, shown);
  };
  env.redraw = (): void => {
    if (queued || over || !env.calm) return;
    queued = true;
    requestAnimationFrame((now) => {
      queued = false;
      if (!over) draw(now / 1000, 0);
    });
  };
  const sync = (): void => {
    if (over) return;
    const wanted = visible && !env.calm;
    if (wanted && !stop) stop = onFrame(draw, 2);
    else if (!wanted) {
      stop?.();
      stop = undefined;
      if (env.calm) env.redraw();
    }
  };
  const measure = (): void => {
    const { clientWidth, clientHeight } = root;
    if (!clientWidth || !clientHeight) return;
    art.resize?.(clientWidth, clientHeight, Math.min(devicePixelRatio || 1, 3));
    env.redraw();
  };
  measure();
  const size = new ResizeObserver(measure);
  size.observe(root);
  const sight = new IntersectionObserver((entries) => {
    visible = entries.at(-1)?.isIntersecting ?? false;
    sync();
  });
  sight.observe(root);
  document.addEventListener("themechange", () => {
    if (over) return;
    env.dark = resolveTheme() === "dark";
    art.theme?.(env.dark);
    env.redraw();
  });
  onCalm((now) => {
    env.calm = now;
    sync();
  });
  // On paper the markup says it all, and a canvas nothing.
  const live = ({ type }: { type: string }): void => {
    root.toggleAttribute("data-live", type !== "beforeprint" && !over);
  };
  addEventListener("beforeprint", live);
  addEventListener("afterprint", live);
  live({ type: "start" });
  return () => {
    over = true;
    stop?.();
    size.disconnect();
    sight.disconnect();
  };
}

/** How often a piece may lose its graphics before it stays with its markup. */
const LIVES = 3;

/**
 * Mounts the piece in `root`. A browser may take the graphics away, from a tab in the
 * background for one: the piece then goes back to its markup and starts over from it the next
 * time it is on screen.
 */
async function start(root: HTMLElement, lives = LIVES): Promise<void> {
  const markup = root.cloneNode(true) as HTMLElement;
  const env: ArtEnv = {
    dark: resolveTheme() === "dark",
    calm: calm(),
    touch: matchMedia("(pointer: coarse)").matches,
    lang: document.documentElement.lang.startsWith("pt") ? "pt" : "en",
    redraw: () => {},
  };
  try {
    const { mount } = await PIECES[`./${root.dataset.art}/index.ts`]!();
    const end = run(root, await mount(root, env), env);
    const lost = (): void => {
      end();
      root.replaceWith(markup);
      if (lives > 1) onSight(markup, () => void start(markup, lives - 1));
    };
    root.addEventListener("webglcontextlost", lost, { capture: true, once: true });
  } catch (error) {
    // A piece that cannot start (no WebGL) leaves its markup, which says the same.
    console.warn(`art "${root.dataset.art}" stays still:`, error);
  }
}

/** Calls `then` once, when `target` is on screen in a tab that is being looked at. */
function onSight(target: Element, then: () => void): void {
  if (document.hidden) {
    document.addEventListener("visibilitychange", () => onSight(target, then), { once: true });
    return;
  }
  const sight = new IntersectionObserver((entries) => {
    if (!entries.at(-1)?.isIntersecting) return;
    sight.disconnect();
    then();
  });
  sight.observe(target);
}

/** Resolves when the page has a moment to spare. */
export function spare(): Promise<void> {
  return new Promise((resolve) => {
    if ("requestIdleCallback" in window) requestIdleCallback(() => resolve(), { timeout: 400 });
    else setTimeout(resolve, 60);
  });
}

/**
 * Starts every piece on the page as it comes near. The pieces on the stage are hidden from the
 * observer until their project arrives, which is too late to start: they are made ready one
 * after another as soon as the stage itself is near.
 */
export function hostArt(): void {
  const started = new Set<HTMLElement>();
  const once = async (root: HTMLElement): Promise<void> => {
    if (started.has(root)) return;
    started.add(root);
    await start(root);
  };
  const near = new IntersectionObserver(
    async (entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        near.unobserve(target);
        if (target.matches("[data-art]")) void once(target as HTMLElement);
        else
          for (const root of target.querySelectorAll<HTMLElement>("[data-art]")) {
            await spare();
            await once(root);
          }
      }
    },
    { rootMargin: "100% 0px" },
  );
  for (const target of document.querySelectorAll("[data-art], [data-stage]")) near.observe(target);
}
