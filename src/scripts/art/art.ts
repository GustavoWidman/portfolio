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
import { light, resolveTheme } from "../features/theme";
import { calm, onCalm } from "../motion";
import { onSight } from "../sight";
import { spare } from "../spare";
import { retellable } from "../travel/retell";

export interface ArtEnv {
  dark: boolean;
  /** How far the light is: 0 by day, 1 by night, and between them while the theme changes. */
  night: number;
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
   * The colours are other ones than before. While the theme changes this comes at every step, and
   * `env.night` says how far the light is.
   */
  theme?(): void;
  /**
   * New colours take this piece long. It gets those of the other theme once, and its last picture
   * lies over the new one and goes out with the light.
   */
  slow?: true;
  /**
   * The page is in the other language, as `env.lang` is, and so is every word of the markup that
   * is still there. A piece that has written words of its own writes them again.
   */
  retell?(): void;
}

export type MountArt = (root: HTMLElement, env: ArtEnv) => Art | Promise<Art>;

const PIECES = import.meta.glob<{ mount: MountArt }>("./*/index.ts");
const shownBy = new WeakMap<Element, number>();

/** The stage tells how much of a panel has arrived. */
export function setShown(panel: Element, shown: number): void {
  shownBy.set(panel, shown);
}

/** Puts what a canvas shows on one of its own above it, together with the last one that lay there. */
function leave(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const ghost = canvas.cloneNode(false) as HTMLCanvasElement;
  const pen = ghost.getContext("2d")!;
  pen.drawImage(canvas, 0, 0);
  const last = canvas.nextElementSibling;
  if (last instanceof HTMLCanvasElement && "ghost" in last.dataset) {
    pen.globalAlpha = Number(last.style.opacity);
    pen.drawImage(last, 0, 0);
    last.remove();
  }
  ghost.dataset.ghost = "";
  canvas.after(ghost);
  return ghost;
}

/**
 * Runs a mounted piece until its signal is aborted. What it returns has the piece take the room
 * it has now, before the page is drawn again.
 */
function run(root: HTMLElement, art: Art, env: ArtEnv): () => void {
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
    // On the way from one theme to the other there are no colours yet that would last.
    stale = Boolean(art.slow && light.left);
    art.theme?.();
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
  /** The size the piece was given last, and whether it had it before the browser told. */
  let given = "";
  let ahead = false;
  const room = (): string => `${root.clientWidth}x${root.clientHeight}`;
  const measure = (): void => {
    const { clientWidth, clientHeight } = root;
    if (!clientWidth || !clientHeight || signal.aborted) return;
    given = room();
    art.resize?.(clientWidth, clientHeight, Math.min(devicePixelRatio || 1, 3));
    env.redraw();
  };
  measure();
  const size = new ResizeObserver(() => {
    if (!ahead || room() !== given) measure();
    ahead = false;
  });
  size.observe(root);
  const sight = new IntersectionObserver((entries) => {
    visible = entries.at(-1)?.isIntersecting ?? false;
    sync();
  });
  sight.observe(root);
  const inSight = (): boolean => visible && !(panel && (shownBy.get(panel) ?? 1) <= 0.001);
  let ghosts: HTMLCanvasElement[] = [];
  const turned = (): void => {
    env.dark = resolveTheme() === "dark";
    if (!art.slow || !inSight()) return;
    if (light.left)
      ghosts = [...root.querySelectorAll<HTMLCanvasElement>("canvas:not([data-ghost])")].map(leave);
    recolour();
    stale = false;
    drawNow();
  };
  const lit = (): void => {
    env.night = light.night;
    for (const ghost of ghosts) {
      if (light.left) ghost.style.opacity = String(light.left);
      else ghost.remove();
    }
    if (!light.left) ghosts = [];
    if (!inSight()) {
      // Out of sight there is time: the colours are made when the piece is next looked at.
      stale = true;
      if (env.calm) void spare().then(() => stale && !signal.aborted && (recolour(), env.redraw()));
    } else if (!art.slow || (stale && !light.left)) {
      recolour();
      if (!stop) drawNow();
    }
  };
  document.addEventListener("themechange", turned, { signal });
  document.addEventListener("light", lit, { signal });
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
  return () => {
    if (room() === given) return;
    ahead = true;
    measure();
    if (inSight()) drawNow();
  };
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

interface Life {
  end(): void;
  /** Tells a piece its markup in the other language; false when that has another shape. */
  retell(fresh: HTMLElement): boolean;
}

const lifeOf = new WeakMap<Element, Life>();

const pageLanguage = (): "en" | "pt" =>
  document.documentElement.lang.startsWith("pt") ? "pt" : "en";

/** How often a piece may lose its graphics before it stays with its markup. */
const LIVES = 3;

/**
 * Mounts the piece in `root`. A browser may take the graphics away, from a tab in the
 * background for one: the piece then goes back to its markup and starts over from it the next
 * time it is on screen.
 */
async function start(root: HTMLElement, page: AbortSignal, lives = LIVES): Promise<void> {
  let markup = root.cloneNode(true) as HTMLElement;
  const tell = retellable(root);
  let art: Art | undefined;
  let settle: (() => void) | undefined;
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
  const env: ArtEnv = {
    dark: resolveTheme() === "dark",
    night: light.night,
    calm: calm(),
    touch: matchMedia("(pointer: coarse)").matches,
    lang: pageLanguage(),
    signal,
    redraw: () => {},
  };
  lifeOf.set(root, {
    end: () => life.abort(),
    retell(fresh) {
      if (!tell(fresh)) return false;
      markup = fresh;
      env.lang = pageLanguage();
      art?.retell?.();
      settle?.();
      env.redraw();
      return true;
    },
  });
  try {
    const { mount } = await PIECES[`./${root.dataset.art}/index.ts`]!();
    if (signal.aborted) return;
    const lost = (): void => {
      life.abort();
      root.replaceWith(markup);
      if (lives > 1) onSight(markup, () => void start(markup, page, lives - 1), { signal: page });
      else keep(markup);
    };
    root.addEventListener("webglcontextlost", lost, { capture: true, once: true, signal });
    const { lang } = env;
    art = await mount(root, env);
    if (signal.aborted) return;
    if (env.lang !== lang) art.retell?.();
    settle = run(root, art, env);
  } catch (error) {
    // A piece that cannot start (no WebGL) leaves its markup, which says the same.
    keep(root);
    console.warn(`art "${root.dataset.art}" stays still:`, error);
  }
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
  const soon = comes(3, (stage) => {
    void oneByOne(stage.querySelectorAll<HTMLElement>("[data-art]"));
  });
  for (const root of document.querySelectorAll("[data-art]")) near.observe(root);
  for (const stage of document.querySelectorAll("[data-stage]")) soon.observe(stage);

  // In another language a piece goes on with its new words. One that has not started is still as
  // its markup has it.
  document.addEventListener(
    "retell",
    (event) => {
      const words = (event as CustomEvent<Element>).detail.querySelectorAll("[data-art]");
      document.querySelectorAll<HTMLElement>("main [data-art]").forEach((old, i) => {
        const fresh = document.importNode(words[i]!, true) as HTMLElement;
        const life = lifeOf.get(old);
        if ((life?.retell ?? retellable(old))(fresh)) return;
        old.replaceWith(fresh);
        life?.end();
        near.observe(fresh);
      });
    },
    { signal: page },
  );
}
