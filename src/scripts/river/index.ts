/**
 * The river behind the pages. `survey` lays its course through the text, a worker solves the
 * water, `Water` draws the part of it in the window, and `Swimmer` is the salmon in it. They
 * stay when a page takes the place of another: the old water thins out where it was, the new
 * one comes through, and the salmon swims on.
 *
 * The water is on two canvases that lie on the page and scroll with the text by themselves
 * (`sheets.ts`).
 */
import { monoReady } from "../art/ink";
import { onLoss } from "../art/link";
import { spare } from "../spare";
import { clamp, damp, mix, onFrame, smoothstep } from "../clock";
import { DUSK_MS } from "../dusk";
import { calm, onCalm } from "../motion";
import { currentPage, onPage } from "../page";
import { lightOf } from "../sea/light";
import { onSight } from "../sight";
import { Body } from "./body";
import { NODES, room, visible } from "./fish";
import { onDrift } from "./drift";
import { cell, inks, NARROW } from "./look";
import { Stir } from "./stir";
import { Sheets } from "./sheets";
import { onSurge } from "./surge";
import { survey } from "./survey";
import { Route, Swimmer } from "./swim";
import { tide } from "./tide";
import { passage } from "./voyage";
import { SEGMENTS } from "./water";
import type { Build } from "./fish";
import type { Inks } from "./look";
import type { Job, Reach } from "./solve";
import type { Survey } from "./survey";
import type { Load, Scene, Water } from "./water";
import type { Words } from "./words";

/** Characters that pass a point of a line in a second. */
const PACE = 1.7;
/** Seconds the water of a new course takes to come through, and that of the last one to go. */
const BLEND = 0.6;
/** Speed of the water while the visitor is carried to another place, in pixels per second. */
const RUSH = 3600;
/** Courses kept solved, for pages the visitor goes back to. */
const KEPT = 4;
/** Every canvas is taller than the window by this many margins. */
const SPAN = 1.5;
/** No stage on the page: far above everything. */
const NOWHERE = -1e6;

let workers: Worker[] | undefined;
/** Workers do not start here, so the page does the sums itself. */
let broken = false;
const solved = new Map<string, Reach[]>();

/** Two workers, since the home page has two long reaches. */
function solvers(): Worker[] {
  workers ??= [0, 1].map(() => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("error", () => (broken = true));
    return worker;
  });
  return workers;
}

function solveIn(worker: Worker, job: Job): Promise<Reach> {
  return new Promise((resolve, reject) => {
    const { port1, port2 } = new MessageChannel();
    const answered = new AbortController();
    port1.addEventListener("message", ({ data }: MessageEvent<Reach>) => {
      answered.abort();
      port1.close();
      resolve(data);
    });
    port1.start();
    worker.addEventListener("error", reject, { signal: answered.signal });
    worker.postMessage(job, [port2]);
    if (broken) reject(new Error("no workers"));
  });
}

async function solveAll(jobs: Job[]): Promise<Reach[]> {
  const key = JSON.stringify(jobs);
  const known = solved.get(key);
  if (known) return known;
  let reaches: Reach[];
  try {
    const at = solvers();
    reaches = await Promise.all(jobs.map((job, i) => solveIn(at[i % at.length]!, job)));
  } catch {
    const { solve } = await import("./solve");
    reaches = jobs.map(solve);
  }
  solved.set(key, reaches);
  if (solved.size > KEPT) solved.delete(solved.keys().next().value!);
  return reaches;
}

/** The water of one page: on its way in, there, or on its way out. */
interface Flow {
  plan: Survey;
  reaches: Reach[];
  /** The water of every reach, for each of the canvases. */
  loads: Load[][];
  /** The titles in it, on the blog's first page. */
  words?: Words | undefined;
  route: Route;
  /** How much of it shows, and whether it is leaving. */
  alpha: number;
  /** How far the page it was laid on lies from the one that is there now. */
  shift: number;
}

/** The part of a path above a height of the page: where the river thins out the fish leaves it. */
function before(path: Float32Array, y: number): Float32Array {
  let end = path.length;
  while (end > 30 && path[end - 2]! > y) end -= 3;
  return path.subarray(0, end);
}

/** Which points of a path are beside the window. */
const beside = (path: Float32Array, i: number, width: number): boolean =>
  path[i]! < 0 || path[i]! > width;

/**
 * Two reaches overlap where one leaves the window and the next comes back into it. Cuts both
 * half way between, so that their paths make one line.
 */
function meet(from: Float32Array, to: Float32Array, width: number): [Float32Array, Float32Array] {
  let out = from.length - 3;
  while (out > 0 && beside(from, out, width)) out -= 3;
  let back = 0;
  while (back < to.length - 3 && beside(to, back, width)) back += 3;
  const y = (from[out + 1]! + to[back + 1]!) / 2;
  let end = from.length;
  while (end > out + 3 && from[end - 2]! > y) end -= 3;
  let start = 0;
  while (start < back && to[start + 1]! < y) start += 3;
  return [from.subarray(0, end), to.subarray(start)];
}

/** The paths of a page: the reaches before the stage in one, and those after it in another. */
function lines(plan: Survey, reaches: Reach[]): Float32Array[] {
  const join = (parts: Float32Array[]): Float32Array => {
    const all = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length;
    }
    return all;
  };
  const paths = reaches.map(({ path }) => before(path, plan.fade[0]));
  for (let i = plan.cover ? 2 : 1; i < paths.length; i++)
    [paths[i - 1], paths[i]] = meet(paths[i - 1]!, paths[i]!, plan.width) as [
      Float32Array<ArrayBuffer>,
      Float32Array<ArrayBuffer>,
    ];
  return plan.cover ? [paths[0]!, join(paths.slice(1))] : [join(paths)];
}

/** The titles that drift in the first reach, where a page lets those it lists do so. */
async function wordsOf(
  waters: readonly Water[],
  { width }: Survey,
  reach: Reach,
  family: string,
): Promise<Words | undefined> {
  const titles = document.querySelectorAll<HTMLElement>("[data-drift] [data-title]");
  if (!titles.length) return undefined;
  const { signal } = currentPage();
  const { Words, pressable } = await import("./words");
  if (signal.aborted) return undefined;
  pressable(signal);
  const list = [...titles].map((one) => ({ slug: one.dataset.title!, text: one.textContent! }));
  return new Words(waters, reach, list, cell(width), family, Math.min(devicePixelRatio || 1, 2));
}

/** The salmon for a window of this width. */
const salmon = (width: number): Build =>
  width < NARROW ? { length: 160, step: 6.4, size: 0.94 } : { length: 238, step: 8, size: 1 };

async function start(
  holder: HTMLElement,
  canvases: readonly HTMLCanvasElement[],
  layers: readonly [HTMLCanvasElement, HTMLCanvasElement],
  foot: HTMLElement,
): Promise<void> {
  let sheets = new Sheets(canvases);
  const body = new Body(...layers);
  /** Where the layer of the salmon at sea begins, from the top of the sea. */
  const pool = layers[1].parentElement!;
  const rise = pool.offsetTop;
  /** The height of the window without the bars of the browser, as far as it is known. */
  const tallest = (): number => Math.max(screen, parseFloat(getComputedStyle(pool).minHeight) || 0);
  // The workers come in while the fonts do.
  Promise.resolve()
    .then(solvers)
    .catch(() => (broken = true));
  const family = await monoReady();

  let now: Flow | undefined;
  let gone: Flow | undefined;
  let width = 0;
  let build = salmon(innerWidth);
  let fish = new Swimmer(build.length);
  let placed = false;
  let stroke = 0;
  let stir = new Stir(innerWidth < NARROW);
  let screen = innerHeight;
  /** How far outside of the window there is water, for a page that goes faster than the script. */
  let margin = 0;
  /** Where the page is scrolled to, and how fast it goes, in pixels per second. */
  let here = scrollY;
  let pace = 0;
  let turn = 0;
  /** The graphics are gone, and there are no new ones yet. */
  let lost = false;
  let stop: (() => void) | undefined;

  /** The posts the search is about, if one is on. */
  let lit: ReadonlySet<string> | undefined;

  /** The rapids: where they carry the visitor (1 down, -1 up), and how much of them shows. */
  const rush = { way: 0, on: false, alpha: 0, run: 0, x: 0 };
  /** The colours as drawn, on their way from one theme to the other. */
  const light: { from: Inks; to: Inks; at: number } = { from: inks(), to: inks(), at: 1 };

  const scene: Scene = {
    top: 0,
    time: 30,
    slots: 0,
    eddies: stir.eddies,
    hand: stir.hand,
    segments: new Float32Array(SEGMENTS * 4),
    radii: new Float32Array(SEGMENTS * 2),
    box: new Float32Array(4),
  };
  /** The salmon as the sea has to know it, while it is there. */
  const guest = {
    segments: scene.segments,
    radii: scene.radii,
    box: scene.box,
    light: 1,
  };

  /** Tells the water where the body is. */
  const embody = (shift: number): void => {
    const { segments, radii, box } = scene;
    const { spine, away, above } = fish;
    const length = fish.length * (away?.grown ?? 1);
    let left = Infinity;
    let high = Infinity;
    let right = -Infinity;
    let low = -Infinity;
    for (let i = 0; i < NODES; i++) {
      const x = spine[i * 2]!;
      const y = spine[i * 2 + 1]! + shift;
      left = Math.min(left, x);
      high = Math.min(high, y);
      right = Math.max(right, x);
      low = Math.max(low, y);
    }
    const spare = length * 0.5;
    box[0] = left - spare;
    box[1] = high - spare;
    box[2] = right + spare;
    box[3] = low + spare;
    for (let i = 0; i < SEGMENTS; i++) {
      for (let k = 0; k < 4; k++) segments[i * 4 + k] = spine[i * 2 + k]! + (k & 1 ? shift : 0);
      radii[i * 2] = room(i / SEGMENTS) * length;
      radii[i * 2 + 1] = room((i + 1) / SEGMENTS) * length;
    }
    // The water closes over what is under it.
    for (let i = 0; i < SEGMENTS * 2; i++) {
      const node = (i + 1) >> 1;
      const left = fish.light * (above ? visible(node / SEGMENTS, above) : 1);
      if (left < 1) radii[i] = Math.max(0.5, radii[i]! * left);
    }
  };

  const draw = (): void => {
    const flow = now ?? gone;
    if (!flow) return;
    if (!stop) here = scrollY;
    const { cover } = flow.plan;
    const covered =
      cover &&
      !gone &&
      here > cover[0] + flow.shift + 8 &&
      here + screen < cover[1] + flow.shift - 8 &&
      !rush.alpha;
    body.hide(Boolean(covered));
    if (covered) return;
    const { away, spine, light } = fish;
    // The sea comes in over the end of the river: from there on it is above that water.
    let low = -Infinity;
    for (let i = 1; i < NODES * 2; i += 2) low = Math.max(low, spine[i]!);
    const sea = low > flow.plan.fade[0] && flow.route.sea;
    body.draw(spine, here - flow.shift, light, {
      sea,
      from: sea ? flow.plan.height + rise : -flow.shift,
      grown: away?.grown ?? 1,
      above: fish.above,
    });
    tide.guest = sea ? guest : undefined;
    guest.light = light;
    scene.hand = stir.hand;
    scene.eddies = stir.eddies;
    embody(flow.shift);
    const open = 1 - rush.alpha;
    sheets.draw(scene, { here, screen, pace, margin }, (water, sheet, from, to) => {
      for (const one of [now, gone]) {
        if (!one || one.alpha * open < 0.02) continue;
        const { plan, shift, alpha, loads } = one;
        water.course(shift, alpha * open, plan.fade, plan.cover?.[1] ?? NOWHERE);
        for (const load of loads) water.draw(load[sheet]!, from, to);
        // Titles that go are out of the way before there is something else to read.
        one.words?.draw(sheet, scene, shift, (one === gone ? alpha ** 4 : alpha) * open);
      }
      if (rush.alpha > 0.02) water.rapids(scene, rush.x, rush.run, rush.alpha, here, screen);
    });
  };

  const release = (flow: Flow | undefined): void => {
    for (const load of flow?.loads ?? []) sheets.drop(load);
    flow?.words?.drop();
  };

  const recolour = (): void => {
    const { from, to, at } = light;
    const blend = (key: keyof Inks): Inks[keyof Inks] => {
      const [a, b] = [from[key], to[key]];
      return [mix(a[0], b[0], at), mix(a[1], b[1], at), mix(a[2], b[2], at)];
    };
    const inks = { deep: blend("deep"), pale: blend("pale"), salmon: blend("salmon") };
    sheets.colours(inks);
    body.colours(inks);
  };

  const frame = (_: number, step: number): void => {
    scene.time += step;
    scene.slots += step * PACE;
    if (light.at < 1) {
      light.at = Math.min(1, light.at + (step * 1000) / DUSK_MS);
      recolour();
    }
    if (now && now.alpha < 1) now.alpha = Math.min(1, now.alpha + step / BLEND);
    now?.words?.step(step);
    if (gone) {
      gone.alpha -= step / BLEND;
      if (gone.alpha <= 0 && now) {
        release(gone);
        gone = undefined;
      }
    }
    if (rush.on || rush.alpha > 0.004) {
      rush.alpha = damp(rush.alpha, rush.on ? 1 : 0, rush.on ? 11 : 6, step);
      rush.run += rush.way * RUSH * smoothstep(0, 0.9, rush.alpha) * step;
    } else rush.alpha = 0;
    const flow = now ?? gone;
    if (!flow) return;
    stir.step(step, flow.reaches);
    const { shift } = flow;
    pace = damp(pace, (scrollY - here) / Math.max(step, 0.001), 7, step);
    here = scrollY;
    const hand = stir.touching ? { x: stir.hand[0]!, y: stir.hand[1]! - shift } : undefined;
    fish.swim(flow.route, {
      time: scene.time,
      step,
      top: here - shift,
      hand,
      rapids: rush,
    });
    const beat = Math.floor(fish.beat / Math.PI);
    if (beat !== stroke) {
      stroke = beat;
      if (fish.effort > 0.42 && !fish.away) {
        const { spine, length, effort } = fish;
        stir.shed(
          spine[NODES * 2 - 2]!,
          spine[NODES * 2 - 1]! + shift,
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
    if (!now) return;
    release(gone);
    gone = undefined;
    now.alpha = light.at = 1;
    rush.on = false;
    rush.alpha = 0;
    recolour();
    fish.place(now.route, 0);
    draw();
  };

  const sync = (): void => {
    if (calm()) {
      stop?.();
      stop = undefined;
      stir.leave();
      rest();
    } else stop ??= onFrame(frame, 3);
  };

  /** Sizes the canvas and the fish for a window of this width. */
  const fit = (): void => {
    const narrow = width < NARROW;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    margin = Math.round(Math.max(screen, 600) * (narrow ? 0.5 : 0.32));
    // whole pixels: one of them lies where the other ends
    sheets.fit(width, Math.round(screen + margin * SPAN), cell(width), family, dpr);
    build = salmon(width);
    body.size(build, cell(width), family, dpr);
    recolour();
    fish = new Swimmer(build.length);
    placed = false;
    stir = new Stir(narrow);
  };

  /** Lets the water of the page that was there thin out, `shift` away from where it was. */
  const letGo = (shift: number): void => {
    if (now) {
      release(gone);
      gone = now;
      now = undefined;
    }
    if (gone) gone.shift += shift;
  };

  const layout = async (): Promise<void> => {
    if (lost) return;
    const mine = ++turn;
    const plan = survey(holder, currentPage().kind);
    if (!plan) {
      letGo(0);
      return;
    }
    const reaches = await solveAll(plan.jobs);
    const words = await wordsOf(sheets.waters, plan, reaches[0]!, family);
    if (mine !== turn) {
      words?.drop(); // the page changed shape in the meantime
      return;
    }
    const first = !now && !gone;
    if (plan.width !== width) {
      release(now);
      release(gone);
      now = gone = undefined;
      width = plan.width;
      screen = innerHeight;
      fit();
    }
    const by = (now ?? gone)?.shift ?? 0;
    let alpha = 0;
    if (now && gone && now.alpha < gone.alpha) {
      // It had only begun to show: the next one goes on in its place.
      ({ alpha } = now);
      release(now);
      now = undefined;
    } else if (now) {
      alpha = 1 - now.alpha;
      letGo(0);
    }
    words?.light(lit);
    const loads = reaches.map((reach, i) => sheets.load(!i && words ? words.rest : reach));
    const paths = lines(plan, reaches);
    const mouth = paths.at(-1)!;
    const { height, width: across } = plan;
    const route = new Route(paths, {
      passage:
        mouth.length < 6
          ? undefined
          : passage(mouth, lightOf(foot), {
              foot: height,
              tall: foot.offsetHeight,
              width: across,
              screen,
              length: fish.length,
            }),
      cover: plan.cover,
      width: plan.width,
      height: plan.height,
      screen,
      tallest: tallest(),
      opening: width < NARROW ? 0.83 : 0.72,
      body: fish.length,
    });
    now = {
      plan,
      reaches,
      loads,
      words,
      route,
      alpha: first || !gone || calm() ? 1 : alpha,
      shift: 0,
    };
    if (!placed) fish.place(route, scrollY);
    else fish.carry(route, by);
    placed = true;
    sync();
    if (stop) draw();
    holder.setAttribute("data-live", "");
  };

  await document.fonts.ready;
  await layout();
  void spare().then(() => sheets.prepare());

  let wait = 0;
  const again = (): void => {
    clearTimeout(wait);
    wait = window.setTimeout(() => {
      const plan = now?.plan;
      const { width: across, height } = holder.getBoundingClientRect();
      // the browser's own bars only change the height of the window
      if (!width || across !== plan?.width || Math.abs(height - (plan?.height ?? 0)) > 1)
        void layout();
    }, 120);
  };
  new ResizeObserver(again).observe(holder);
  addEventListener("resize", () => {
    if (innerHeight <= screen) return;
    screen = innerHeight;
    now?.route.fold(screen);
    if (screen + margin * SPAN * 0.6 <= sheets.turns.tall) return;
    width = 0; // the canvases are too short for this window
    again();
  });
  let seen = scrollY;
  addEventListener("scroll", () => (seen = scrollY), { passive: true });
  /** How far the window was just put away from where the reader had it. */
  const moved = (): number => {
    const by = scrollY - seen;
    seen = scrollY;
    return by;
  };
  /**
   * The same page in the other language: the lines of text are other stones. Until the new
   * course is there, the water keeps its place in the window, as the text does.
   */
  const hold = (): void => {
    const by = moved();
    for (const flow of [now, gone]) if (flow) flow.shift += by;
    sheets.turns.move(by);
  };
  const anew = (): void => {
    here = scrollY;
    pace = 0;
    if (stop) draw(); // the window may show the page before the next frame of the river
    void layout();
  };
  let path = location.pathname;
  onPage(() => {
    clearTimeout(wait);
    if (location.pathname === path) hold();
    else {
      const by = moved();
      sheets.turns.move(by);
      letGo(by);
    }
    path = location.pathname;
    anew();
  });
  document.addEventListener("languagechange", () => {
    hold();
    anew();
  });
  const dusk = (): void => {
    light.from = {
      deep: light.from.deep.map((v, i) => mix(v, light.to.deep[i]!, light.at)) as Inks["deep"],
      pale: light.from.pale.map((v, i) => mix(v, light.to.pale[i]!, light.at)) as Inks["pale"],
      salmon: light.from.salmon.map((v, i) =>
        mix(v, light.to.salmon[i]!, light.at),
      ) as Inks["salmon"],
    };
    light.to = inks();
    light.at = stop ? 0 : 1;
    recolour();
    if (!stop) draw();
  };
  document.addEventListener("themechange", dusk);
  onCalm(sync);
  onSurge((way) => {
    if (calm()) return;
    if (way) {
      if (rush.alpha < 0.05) rush.x = clamp(fish.spine[0]!, width * 0.2, width * 0.8);
      rush.way = way;
    }
    rush.on = way !== 0;
  });

  onDrift({
    light: (slugs) => {
      lit = slugs;
      now?.words?.light(slugs);
      if (stop || !now) return;
      now.words?.step(1);
      draw();
    },
    touch: (x, y) => stop && stir.move(x, y + scrollY),
    at: (x, y) => {
      const up = scrollY - (now?.shift ?? 0);
      const found = now?.words?.at(x, y + up, scene.slots);
      return found && { ...found, top: found.top - up };
    },
    hand: (slug) => stop && now?.words?.hand(slug),
    take: (slug) => now?.words?.take(slug),
  });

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
  // It goes under and comes up again for whoever copies the address.
  document.addEventListener("mailcopied", () => stop && fish.dip());
  for (const type of ["touchstart", "touchmove"] as const) {
    addEventListener(
      type,
      ({ touches: [touch] }) => {
        if (stop && touch) stir.move(touch.clientX, touch.clientY + scrollY);
      },
      { passive: true },
    );
  }
  addEventListener("touchend", () => stir.leave(), { passive: true });
  // Android ends the touch when it starts to scroll, and tells the script in every frame.
  addEventListener("touchcancel", () => stir.leave(), { passive: true });
  // A click and not a touch: a finger that only scrolls past does not frighten the fish.
  addEventListener("click", (event) => {
    if (!stop || !now || !event.detail || (event.target as Element).closest("a, button, input"))
      return;
    const y = event.clientY + scrollY;
    const { cover } = now.plan;
    if (cover && y > cover[0] && y < cover[1]) return;
    if (fish.distance(event.clientX, y) < 74) fish.dart();
  });
  const guard = (sheet: number): void =>
    onLoss(canvases[sheet]!, (blank) => {
      canvases = canvases.map((one, i) => (i === sheet ? blank : one));
      const already = lost;
      lost = true;
      stop?.();
      stop = undefined;
      turn++;
      now = gone = undefined;
      holder.removeAttribute("data-live");
      if (already) return;
      onSight(holder, () => {
        try {
          sheets = new Sheets(canvases);
        } catch (error) {
          dry(error);
          return;
        }
        lost = false;
        width = 0;
        canvases.forEach((one, i) => guards.has(one) || (guards.add(one), guard(i)));
        void layout().then(() => sheets.prepare());
      });
    });
  const guards = new WeakSet(canvases);
  canvases.forEach((_, i) => guard(i));
}

/** Without WebGL the page stays as it is, with the room the river would have taken given back. */
function dry(error: unknown): void {
  document.documentElement.classList.add("dry");
  console.warn("the river stays dry:", error);
}

const holder = document.querySelector<HTMLElement>("[data-river]");
const canvases = holder?.querySelectorAll<HTMLCanvasElement>("canvas[data-blank]");
const layers = document.querySelectorAll<HTMLCanvasElement>("[data-salmon]");
const foot = document.querySelector<HTMLElement>("#contact");
if (holder && canvases?.length === 2 && layers[0] && layers[1] && foot) {
  start(holder, [...canvases], [layers[0], layers[1]], foot).catch(dry);
}
