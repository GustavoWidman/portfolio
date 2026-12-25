/**
 * The river of the home page. `survey` lays its course through the text, a worker solves the
 * water, `Water` draws the part of it in the window, and `Swimmer` is the salmon in it.
 *
 * The canvas is a little taller than the window and lies on the page, so it scrolls with the
 * text by itself; it is moved only when the window comes near one of its ends.
 */
import { monoReady } from "../art/ink";
import { onFrame } from "../clock";
import { calm, onCalm } from "../motion";
import { NODES, paintFish } from "./fish";
import { cell, inks, NARROW } from "./look";
import { Stir } from "./stir";
import { survey } from "./survey";
import { Route, Swimmer } from "./swim";
import { MARKS, SEGMENTS, Water } from "./water";
import type { Build } from "./fish";
import type { Job, Reach } from "./solve";
import type { Survey } from "./survey";
import type { Load, Scene } from "./water";

/** Characters that pass a point of a line in a second. */
const PACE = 1.7;
/** Seconds a new course takes to come through when the page changes shape. */
const BLEND = 0.6;

let worker: Worker | undefined;
async function solveAway(job: Job): Promise<Reach> {
  try {
    worker ??= new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const at = worker;
    return await new Promise<Reach>((resolve, reject) => {
      at.addEventListener("message", ({ data }: MessageEvent<Reach>) => resolve(data), {
        once: true,
      });
      at.addEventListener("error", reject, { once: true });
      at.postMessage(job);
    });
  } catch {
    const { solve } = await import("./solve");
    return solve(job);
  }
}

/** The part of a path above a height of the page: the fish does not follow the river out to sea. */
function before(path: Float32Array, y: number): Float32Array {
  let end = path.length;
  while (end > 30 && path[end - 2]! > y) end -= 3;
  return path.subarray(0, end);
}

/** The salmon for a window of this width. */
const salmon = (width: number): Build =>
  width < NARROW ? { length: 160, step: 6.4, size: 0.94 } : { length: 238, step: 8, size: 1 };

/** Half the room the body takes in the water, in body lengths, from nose to tail. */
const room = (s: number): number =>
  0.028 + (s < 0.72 ? 0.066 * Math.sin((s / 0.72) * Math.PI) ** 0.8 : 0);

async function start(holder: HTMLElement, canvas: HTMLCanvasElement): Promise<void> {
  const water = new Water(canvas);
  const family = await monoReady();

  let plan: Survey | undefined;
  let reaches: Reach[] = [];
  let loads: Load[] = [];
  let leaving: Load[] = [];
  let blend = 1;
  let route: Route | undefined;
  let build = salmon(innerWidth);
  let fish = new Swimmer(build.length);
  let stroke = 0;
  let stir = new Stir(innerWidth < NARROW);
  let screen = innerHeight;
  let margin = 0;
  let tall = 0;
  let top = -1;
  let turn = 0;
  let stop: (() => void) | undefined;

  const scene: Scene = {
    top: 0,
    time: 30,
    slots: 0,
    eddies: stir.eddies,
    hand: stir.hand,
    segments: new Float32Array(SEGMENTS * 4),
    radii: new Float32Array(SEGMENTS * 2),
    box: new Float32Array(4),
    marks: new Float32Array(MARKS * 8),
    markCount: 0,
    fade: [0, 1],
    rise: 0,
  };

  const place = (force = false): void => {
    if (!plan) return;
    const most = Math.max(0, plan.height - tall);
    const free = margin * 0.35;
    const fits =
      top >= 0 &&
      (scrollY - top >= free || top === 0) &&
      (top + tall - scrollY - screen >= free || top >= most);
    if (!force && fits) return;
    top = Math.round(Math.min(most, Math.max(0, scrollY - margin)));
    canvas.style.transform = `translate3d(0,${top}px,0)`;
  };

  /** Hands the body in the water to the shader and lists its characters. */
  const embody = (): void => {
    const { segments, radii, box, marks } = scene;
    const { spine, length } = fish;
    box.set([Infinity, Infinity, -Infinity, -Infinity]);
    for (let i = 0; i < NODES; i++) {
      const x = spine[i * 2]!;
      const y = spine[i * 2 + 1]!;
      box[0] = Math.min(box[0]!, x - length * 0.5);
      box[1] = Math.min(box[1]!, y - length * 0.5);
      box[2] = Math.max(box[2]!, x + length * 0.5);
      box[3] = Math.max(box[3]!, y + length * 0.5);
    }
    for (let i = 0; i < SEGMENTS; i++) {
      segments.set(spine.subarray(i * 2, i * 2 + 4), i * 4);
      radii.set([room(i / SEGMENTS) * length, room((i + 1) / SEGMENTS) * length], i * 2);
    }
    scene.markCount = paintFish(spine, build, marks);
  };

  const draw = (): void => {
    if (!plan || !route) return;
    place();
    const covered = scrollY > plan.cover[0] + 8 && scrollY + screen < plan.cover[1] - 8;
    if (covered) return;
    scene.top = top;
    scene.hand = stir.hand;
    scene.eddies = stir.eddies;
    embody();
    water.begin(scene);
    const from = scrollY - margin;
    const to = scrollY + screen + margin;
    for (const load of loads) water.draw(load, from, to, blend);
    if (blend < 1) for (const load of leaving) water.draw(load, from, to, 1 - blend);
    water.fish(scene);
  };

  const frame = (_: number, step: number): void => {
    if (!plan || !route) return;
    scene.time += step;
    scene.slots += step * PACE;
    if (blend < 1) {
      blend = Math.min(1, blend + step / BLEND);
      if (blend === 1) {
        for (const load of leaving) water.drop(load);
        leaving = [];
      }
    }
    stir.step(step, reaches);
    const hand = stir.touching ? { x: stir.hand[0]!, y: stir.hand[1]! } : undefined;
    fish.swim(route, { time: scene.time, step, top: scrollY, hand });
    const beat = Math.floor(fish.beat / Math.PI);
    if (beat !== stroke) {
      stroke = beat;
      if (fish.effort > 0.42) {
        const { spine, length, effort } = fish;
        stir.shed(
          spine[NODES * 2 - 2]!,
          spine[NODES * 2 - 1]!,
          (stroke & 1 ? 1 : -1) * (0.22 + effort * 0.42) * fish.room,
          length * 0.13,
          2.4,
        );
      }
    }
    draw();
  };

  /** Without motion the river lies still and the fish rests in the opening. */
  const rest = (): void => {
    if (!route) return;
    fish.place(route, 0);
    blend = 1;
    draw();
  };

  const sync = (): void => {
    if (!plan) return;
    if (calm()) {
      stop?.();
      stop = undefined;
      stir.leave();
      rest();
    } else stop ??= onFrame(frame, 3);
  };

  const layout = async (): Promise<void> => {
    const mine = ++turn;
    const next = survey(holder);
    if (!next) return;
    const solved = [await solveAway(next.jobs[0]), await solveAway(next.jobs[1])];
    if (mine !== turn) return; // the page changed shape in the meantime
    const first = !plan;
    const resized = plan?.width !== next.width;
    plan = next;
    reaches = solved;
    screen = innerHeight;
    for (const load of leaving) water.drop(load);
    leaving = first || resized ? [] : loads;
    if (resized) for (const load of loads) water.drop(load);
    loads = solved.map((reach) => water.load(reach));
    blend = first || resized || calm() ? 1 : 0;
    scene.fade = next.fade;
    scene.rise = next.cover[1];

    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (resized) {
      margin = Math.round(Math.max(screen, 600) * (next.width < NARROW ? 0.5 : 0.32));
      tall = Math.min(next.height, screen + margin * 2);
      water.size(next.width, tall, dpr);
      water.glyphs(cell(next.width), family, dpr);
      water.colours(inks());
      build = salmon(next.width);
      fish = new Swimmer(build.length);
      stir = new Stir(next.width < NARROW);
    }
    route = new Route(
      [solved[0]!.path, before(solved[1]!.path, next.fade[0] - 20)],
      next.cover,
      next.width,
      next.height,
      screen,
      next.width < NARROW ? 0.83 : 0.72,
      fish.length,
    );
    if (first || resized) fish.place(route, scrollY);
    place(true);
    sync();
    if (stop) draw();
    holder.setAttribute("data-live", "");
  };

  await document.fonts.ready;
  await layout();

  let wait = 0;
  const again = (): void => {
    clearTimeout(wait);
    wait = window.setTimeout(() => {
      const { width: w } = holder.getBoundingClientRect();
      // the browser's own bars only change the height of the window
      if (
        w !== plan?.width ||
        Math.abs(holder.parentElement!.scrollHeight - (plan?.height ?? 0)) > 1
      )
        void layout();
    }, 120);
  };
  new ResizeObserver(again).observe(holder);
  addEventListener("resize", () => {
    if (innerHeight > screen) screen = innerHeight;
    again();
  });
  document.addEventListener("themechange", () => {
    water.colours(inks());
    if (!stop) draw();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    water.colours(inks());
    if (!stop) draw();
  });
  onCalm(sync);

  let asked = 0;
  addEventListener(
    "scroll",
    () => {
      if (!stop && calm()) asked ||= requestAnimationFrame(() => ((asked = 0), draw()));
    },
    { passive: true },
  );
  addEventListener(
    "pointermove",
    (event) => {
      if (stop && event.pointerType !== "touch") stir.move(event.clientX, event.clientY + scrollY);
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () => stir.leave());
  for (const type of ["touchstart", "touchmove"] as const) {
    addEventListener(
      type,
      ({ touches: [touch] }) => {
        if (stop && touch) stir.move(touch.clientX, touch.clientY + scrollY);
      },
      { passive: true },
    );
  }
  for (const type of ["touchend", "touchcancel"] as const) {
    addEventListener(type, () => stir.leave(), { passive: true });
  }
  // A click and not a touch: a finger that only scrolls past does not frighten the fish.
  addEventListener("click", (event) => {
    if (!stop || !event.detail || (event.target as Element).closest("a, button")) return;
    const y = event.clientY + scrollY;
    if (plan && y > plan.cover[0] && y < plan.cover[1]) return;
    if (fish.distance(event.clientX, y) < 74) fish.dart(scrollY);
  });
  // A phone may take the graphics away from a page in the background.
  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    stop?.();
    stop = undefined;
    turn++;
    plan = undefined;
    loads = leaving = [];
    holder.removeAttribute("data-live");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    water.setUp();
    void layout();
  });
}

const holder = document.querySelector<HTMLElement>("[data-river]");
const canvas = holder?.querySelector("canvas");
if (holder && canvas) {
  start(holder, canvas).catch((error: unknown) => {
    // Without WebGL the page stays as it is, with the room the river would have taken given back.
    document.documentElement.classList.add("dry");
    console.warn("the river stays dry:", error);
  });
}
