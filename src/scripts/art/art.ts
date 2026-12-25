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
import { fadeOver } from "../dusk";
import { resolveTheme } from "../features/theme";
import { calm, onCalm } from "../motion";
import { spare } from "../spare";

export interface ArtEnv {
  dark: boolean;
  /** Motion is off: draw the resting picture, no loops. */
  calm: boolean;
  /** The main pointer is a finger. */
  touch: boolean;
  lang: "en" | "pt";
  /** Aborted when the piece ends. For listeners outside the root, timers, observers and workers. */
  signal: AbortSignal;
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
  /**
   * Colours changed; `env.dark` is already the new value. The host fades from the old picture
   * to the next frame, so a piece takes the new colours at once.
   */
  theme?(dark: boolean): void;
}

export type MountArt = (root: HTMLElement, env: ArtEnv) => Art | Promise<Art>;

const PIECES = import.meta.glob<{ mount: MountArt }>("./*/index.ts");
const shownBy = new WeakMap<Element, number>();

/** The stage tells how much of a panel has arrived. */
export function setShown(panel: Element, shown: number): void {
  shownBy.set(panel, shown);
}

/** Runs a mounted piece until its signal is aborted. */
function run(root: HTMLElement, art: Art, env: ArtEnv): void {
  const { signal } = env;
  const panel = root.closest("[data-panel]");
  let stop: (() => void) | undefined;
  let visible = false;
  let arrived = 0;
  let queued = false;
  let stale = false;

  const draw = (time: number, step: number): void => {
    let shown = 1;
    if (!env.calm) {
      if (panel && shownBy.has(panel)) shown = shownBy.get(panel) ?? 1;
      else shown = arrived = Math.min(1, arrived + step * 1.2);
    }
    if (shown > 0.001 || env.calm) art.frame?.(time, step, shown);
  };
  const drawNow = (): void => draw(performance.now() / 1000, 0);
  const recolour = (): void => {
    stale = false;
    art.theme?.(env.dark);
  };
  env.redraw = (): void => {
    if (queued || signal.aborted || !env.calm) return;
    queued = true;
    requestAnimationFrame((now) => {
      queued = false;
      if (!signal.aborted) draw(now / 1000, 0);
    });
  };
  const sync = (): void => {
    if (signal.aborted) return;
    if (visible && stale) recolour();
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
    if (!clientWidth || !clientHeight || signal.aborted) return;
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
  document.addEventListener(
    "themechange",
    () => {
      const dark = resolveTheme() === "dark";
      if (dark === env.dark) return;
      env.dark = dark;
      const inPanel = panel ? (shownBy.get(panel) ?? 1) > 0.001 : true;
      if (visible && inPanel)
        fadeOver(root.querySelectorAll("canvas"), drawNow, () => {
          recolour();
          drawNow();
        });
      else {
        // Out of sight there is time: the colours are made when the piece is next looked at.
        stale = true;
        if (env.calm)
          void spare().then(() => stale && !signal.aborted && (recolour(), env.redraw()));
      }
    },
    { signal },
  );
  onCalm((now) => {
    env.calm = now;
    sync();
  }, signal);
  // On paper the markup says it all, and a canvas nothing.
  const live = ({ type }: { type: string }): void => {
    root.toggleAttribute("data-live", type !== "beforeprint" && !signal.aborted);
  };
  addEventListener("beforeprint", live, { signal });
  addEventListener("afterprint", live, { signal });
  live({ type: "start" });
  signal.addEventListener(
    "abort",
    () => {
      stop?.();
      size.disconnect();
      sight.disconnect();
    },
    { once: true },
  );
}

/** Gives the memory and the graphics of a piece back now instead of when it is collected. */
function release(root: HTMLElement): void {
  for (const canvas of root.querySelectorAll("canvas")) {
    canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.width = canvas.height = 0;
  }
}

/** The markup of a piece stays, so its drawn still is shown (`home.css`). */
function keep(root: HTMLElement): void {
  root.dataset.kept = "";
}

const lifeOf = new WeakMap<Element, AbortController>();

/** How often a piece may lose its graphics before it stays with its markup. */
const LIVES = 3;

/**
 * Mounts the piece in `root`. A browser may take the graphics away, from a tab in the
 * background for one: the piece then goes back to its markup and starts over from it the next
 * time it is on screen.
 */
async function start(root: HTMLElement, page: AbortSignal, lives = LIVES): Promise<void> {
  const markup = root.cloneNode(true) as HTMLElement;
  const life = new AbortController();
  const { signal } = life;
  page.addEventListener("abort", () => life.abort(), { once: true, signal });
  signal.addEventListener(
    "abort",
    () => {
      if (page.aborted || !root.isConnected) release(root);
    },
    { once: true },
  );
  lifeOf.set(root, life);
  const env: ArtEnv = {
    dark: resolveTheme() === "dark",
    calm: calm(),
    touch: matchMedia("(pointer: coarse)").matches,
    lang: document.documentElement.lang.startsWith("pt") ? "pt" : "en",
    signal,
    redraw: () => {},
  };
  try {
    const { mount } = await PIECES[`./${root.dataset.art}/index.ts`]!();
    if (signal.aborted) return;
    const lost = (): void => {
      life.abort();
      root.replaceWith(markup);
      if (lives > 1) onSight(markup, page, () => void start(markup, page, lives - 1));
      else keep(markup);
    };
    root.addEventListener("webglcontextlost", lost, { capture: true, once: true, signal });
    const art = await mount(root, env);
    if (!signal.aborted) run(root, art, env);
  } catch (error) {
    // A piece that cannot start (no WebGL) leaves its markup, which says the same.
    keep(root);
    console.warn(`art "${root.dataset.art}" stays still:`, error);
  }
}

/** Calls `then` once, when `target` is on screen in a tab that is being looked at. */
function onSight(target: Element, signal: AbortSignal, then: () => void): void {
  if (signal.aborted) return;
  if (document.hidden) {
    document.addEventListener("visibilitychange", () => onSight(target, signal, then), {
      once: true,
      signal,
    });
    return;
  }
  const sight = new IntersectionObserver((entries) => {
    if (!entries.at(-1)?.isIntersecting) return;
    sight.disconnect();
    then();
  });
  sight.observe(target);
  signal.addEventListener("abort", () => sight.disconnect(), { once: true });
}

/** Between one piece and the next that are made ready ahead of time. */
const BREATH_MS = 120;

/** How many projects a piece is away from the one on stage, the next one before the last. */
function away(root: HTMLElement): number {
  const stage = root.closest<HTMLElement>("[data-stage]");
  if (!stage) return 0;
  const panels = [...stage.querySelectorAll("[data-panel]")];
  const at = panels.findIndex((panel) => panel.id === stage.dataset.at);
  return Math.abs(panels.indexOf(root.closest("[data-panel]")!) - Math.max(at, 0) - 0.1);
}

/**
 * Starts every piece on the page as it comes near. The pieces on the stage are hidden from the
 * observer until their project arrives, which is too late to start: they are made ready one
 * after another while the stage is still a few screens away. Safari shows no new frame while it
 * compiles a shader or draws a sheet of characters, and here nobody is swiping yet.
 */
export function hostArt(page: AbortSignal): void {
  const started = new Set<Element>();
  const once = async (root: HTMLElement): Promise<void> => {
    if (started.has(root) || !root.isConnected) return;
    started.add(root);
    await start(root, page);
  };
  const oneByOne = async (roots: Iterable<HTMLElement>): Promise<void> => {
    const left = new Set(roots);
    while (left.size) {
      await new Promise((resolve) => setTimeout(resolve, BREATH_MS));
      await spare();
      if (page.aborted) return;
      const next = [...left].reduce((a, b) => (away(b) < away(a) ? b : a));
      left.delete(next);
      await once(next);
    }
  };
  const comes = (screens: number, then: (target: HTMLElement) => void): IntersectionObserver => {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          observer.unobserve(target);
          then(target as HTMLElement);
        }
      },
      { rootMargin: `${screens * 100}% 0px` },
    );
    page.addEventListener("abort", () => observer.disconnect(), { once: true });
    return observer;
  };
  const near = comes(1, (root) => void once(root));
  let close = false;
  const soon = comes(3, (stage) => {
    close = true;
    void oneByOne(stage.querySelectorAll<HTMLElement>("[data-art]"));
  });
  for (const root of document.querySelectorAll("[data-art]")) near.observe(root);
  for (const stage of document.querySelectorAll("[data-stage]")) soon.observe(stage);

  // In another language a piece starts over from its new markup: the one in sight first.
  const swap = (old: HTMLElement, fresh: HTMLElement): void => {
    old.replaceWith(fresh);
    lifeOf.get(old)?.abort();
  };
  const seen = (root: HTMLElement): boolean => {
    const { top, bottom } = root.getBoundingClientRect();
    const panel = root.closest("[data-panel]");
    return bottom > 0 && top < innerHeight && (!panel || (shownBy.get(panel) ?? 1) > 0.001);
  };
  /** The newest words for a piece that is fading out. */
  const newest = new WeakMap<HTMLElement, HTMLElement>();
  document.addEventListener(
    "retell",
    (event) => {
      const words = (event as CustomEvent<Element>).detail.querySelectorAll("[data-art]");
      const later: HTMLElement[] = [];
      document.querySelectorAll<HTMLElement>("main [data-art]").forEach((old, i) => {
        const fresh = document.importNode(words[i]!, true) as HTMLElement;
        if (!started.has(old)) {
          swap(old, fresh);
          near.observe(fresh);
          if (close && fresh.closest("[data-stage]")) later.push(fresh);
        } else if (newest.has(old)) {
          newest.set(old, fresh);
        } else if (!seen(old) || calm()) {
          swap(old, fresh);
          later.push(fresh);
        } else {
          newest.set(old, fresh);
          const gone = old.animate({ opacity: [1, 0] }, { duration: 220, fill: "forwards" });
          void gone.finished.then(() => {
            const next = newest.get(old)!;
            if (page.aborted) return;
            swap(old, next);
            next.animate({ opacity: [0, 1] }, { duration: 420 });
            void once(next);
          });
        }
      });
      void oneByOne(later);
    },
    { signal: page },
  );
}
