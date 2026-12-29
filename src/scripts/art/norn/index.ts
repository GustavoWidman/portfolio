import { NORN_LINES, SERVICES } from "../../../data/norn";
import { pick } from "../../../data/types";
import { clamp, damp } from "../../clock";
import { breather, idler, spare } from "../../spare";
import { monoReady, token } from "../ink";
import { finish, unhurried } from "./engrave";
import { labelsFor } from "./labels";
import { drawSheet, stamp } from "./sheet";
import { ALL, LAYERS, engrave, plant } from "./tree";
import type { Localized } from "../../../data/types";
import type { Art, ArtEnv } from "../art";
import type { Work } from "./engrave";
import type { Sheet } from "./sheet";
import type { Print, Tree } from "./tree";

/** Seconds a root takes to wither and to grow back. */
const WITHER = 1.5;
const GROW = 1.9;
/** Frames the tree takes at least to be drawn as it arrives, and in the colours of another theme. */
const ARRIVE = 26;
const REDRAW = 12;
/** Crumbs beyond the front of a moving root, in samples. */
const CRUMBS = 16;
const CRUMB = [46, 39, 44, 96, 46, 58];
/** Set in the key of an engraving made for the dark theme. */
const DARK = 1 << LAYERS;

const ease = (t: number): number => t * t * (3 - 2 * t);

/** The characters of the picture and where they lie on the canvas. */
interface Grid {
  width: number;
  height: number;
  wide: boolean;
  ratio: number;
  cw: number;
  ch: number;
  cols: number;
  rows: number;
}

interface Root {
  item: HTMLElement;
  button: HTMLButtonElement;
  layer: number;
  alive: boolean;
  /** 0 withered, 1 grown. */
  grown: number;
  /** Ink runs down a root under the pointer between these distances. */
  head: number;
  tail: number;
  lit: boolean;
  light(on: boolean): void;
}

export async function mount(root: HTMLElement, env: ArtEnv): Promise<Art> {
  const picture = root.querySelector<HTMLElement>(".norn__picture")!;
  const canvas = root.querySelector("canvas")!;
  const line = root.querySelector<HTMLElement>(".norn__line")!;
  /** What the line says, once a service has gone or come back. */
  let told: Localized | undefined;
  const pen = canvas.getContext("2d")!;
  const font = await monoReady();

  let grid: Grid | undefined;
  let tree: Tree | undefined;
  let sheet: Sheet | undefined;
  let left = 0;
  /** Distance from the foot of the tree to its farthest tip. */
  let far = 0;
  let spans: Float32Array[] = [];
  /** How far from the foot it is drawn, and the characters that lie at each distance. */
  let reached = 0;
  let crowd = new Uint16Array(0);
  /** A whole tree is being drawn again in other colours. */
  let again = false;
  let drawn = new Uint16Array(0);
  /** Nothing moves: the last frame is the picture. */
  let settled = false;
  /** Counts the trees begun; only the last one is finished. */
  let crop = 0;
  /** The engraving for every set of living roots met so far, and the ones being made. */
  let prints = new Map<number, Print>();
  let jobs = new Map<number, Work<Print>>();
  /** Engraving ahead is under way, or done for the present picture. */
  let busy = false;
  let ready = false;
  let moving = false;

  const roots = SERVICES.map((service, k): Root => {
    const item = root.querySelector<HTMLElement>(`[data-service="${service.id}"]`)!;
    const button = item.querySelector("button")!;
    const self: Root = {
      item,
      button,
      layer: k + 1,
      alive: true,
      grown: 1,
      head: 0,
      tail: 0,
      lit: false,
      light: () => {},
    };
    button.addEventListener("click", () => {
      settled = false;
      self.alive = !self.alive;
      button.setAttribute("aria-pressed", String(self.alive));
      told = self.alive ? NORN_LINES.back(service) : NORN_LINES.gone(service);
      line.textContent = pick(told, env.lang);
      env.redraw();
    });
    const light = (on: boolean) => () => {
      if (self.lit === on) return;
      settled = false;
      self.lit = on;
      if (on) self.head = self.tail = 0;
    };
    self.light = (on) => light(on)();
    button.addEventListener(
      "pointerenter",
      (event) => event.pointerType === "mouse" && light(true)(),
    );
    button.addEventListener("pointerleave", light(false));
    button.addEventListener("focus", () => button.matches(":focus-visible") && light(true)());
    button.addEventListener("blur", light(false));
    return self;
  });

  /** The living root under the pointer: it can be pressed like its name. */
  const under = (event: MouseEvent): Root | undefined => {
    if (!tree || !grid) return undefined;
    const box = canvas.getBoundingClientRect();
    const col = Math.floor(((event.clientX - box.left) * grid.ratio - left) / grid.cw);
    const row = Math.floor(((event.clientY - box.top) * grid.ratio) / grid.ch);
    if (col < 0 || col >= tree.cols || row < 0 || row >= tree.rows) return undefined;
    return roots.find(
      (self) => self.alive && spans[self.layer]![row * tree!.cols + col]! < Infinity,
    );
  };
  canvas.addEventListener("click", (event) => under(event)?.button.click());
  const hover = (event?: PointerEvent): void => {
    const over = event && under(event);
    for (const self of roots) self.light(self === over);
    canvas.style.cursor = over ? "pointer" : "";
  };
  canvas.addEventListener("pointermove", (event) => event.pointerType === "mouse" && hover(event), {
    passive: true,
  });
  canvas.addEventListener("pointerleave", () => hover());

  const keyOf = (alive: number, dark: boolean): number => (dark ? alive | DARK : alive);
  const work = (key: number): Work<Print> => {
    let job = jobs.get(key);
    if (!job) jobs.set(key, (job = engrave(tree!, key & ALL, key >= DARK)));
    return job;
  };
  /** The engraving for a set of living roots, now, however far it has got. */
  const printOf = (alive: number): Print => {
    const key = keyOf(alive, env.dark);
    let known = prints.get(key);
    if (!known) {
      prints.set(key, (known = finish(work(key))));
      jobs.delete(key);
    }
    return known;
  };

  /** What may be shown next: the picture in the other theme, and after a press on each root. */
  const wanted = (): number | undefined => {
    let alive = 1;
    for (const self of roots) if (self.alive) alive |= 1 << self.layer;
    const next = [keyOf(alive, env.dark), keyOf(alive, !env.dark)];
    for (const self of roots) next.push(keyOf(alive ^ (1 << self.layer), env.dark));
    return next.find((key) => !prints.has(key));
  };
  /** Engraves ahead while nothing moves. */
  const prepare = async (): Promise<void> => {
    if (ready || busy) return;
    busy = true;
    await spare();
    const rest = idler();
    const mine = crop;
    const over = (): boolean => env.signal.aborted || mine !== crop || moving;
    let key = wanted();
    while (key !== undefined && !over()) {
      const print = await unhurried(work(key), rest, over);
      if (print) {
        prints.set(key, print);
        jobs.delete(key);
      }
      key = wanted();
    }
    ready = key === undefined;
    busy = false;
  };

  /** Cuts the characters in the colours of the theme and starts the picture over. */
  const ink = (): void => {
    if (!tree || !grid) return;
    const water = token("--water", root);
    const tint = token("--tint", root);
    const fg = token("--fg", root);
    sheet = drawSheet(grid.cw, grid.ch, font, [
      { color: `color-mix(in oklab, ${water} 62%, ${tint})` },
      { color: `color-mix(in oklab, ${water} 82%, ${tint})` },
      { color: water },
      { color: fg, bold: true },
      { color: fg, bold: true },
    ]);
    drawn.fill(0);
    again = reached >= far + CRUMBS;
    reached = 0;
    settled = false;
    pen.clearRect(0, 0, canvas.width, canvas.height);
  };

  const measure = (): Grid | undefined => {
    const width = picture.clientWidth;
    const height = picture.clientHeight;
    if (!width || !height) return undefined;
    const wide = width > 560;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const target = wide ? (ratio > 1.4 ? 4.8 : 5.4) : width / 84;
    const cw = Math.max(4, Math.round(target * ratio));
    const ch = Math.round((cw * 5) / 3);
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    const [cols, rows] = [Math.floor(w / cw), Math.floor(h / ch)];
    return { width: w, height: h, wide, ratio, cw, ch, cols, rows };
  };

  /** Grows the tree for the size of the picture; the last one stays until it is ready. */
  const grow = async (): Promise<void> => {
    const size = measure();
    if (!size || (grid && size.width === grid.width && size.height === grid.height)) return;
    const mine = ++crop;
    const over = (): boolean => env.signal.aborted || mine !== crop;
    const breathe = breather();
    const { cols, rows, cw, ratio, wide } = size;
    const planted = await unhurried(
      plant(cols, rows, wide, labelsFor(cw / ratio, wide)),
      breathe,
      over,
    );
    if (!planted) return;
    const { dark } = env;
    const lengths = Array.from({ length: LAYERS }, () =>
      new Float32Array(cols * rows).fill(Infinity),
    );
    const whole = await unhurried(engrave(planted, ALL, dark, lengths), breathe, over);
    if (!whole) return;
    await breathe();
    if (over()) return;
    tree = planted;
    grid = size;
    spans = lengths;
    far = Math.max(...planted.reach);
    crowd = new Uint16Array(Math.ceil(far) + 1);
    for (let k = 0; k < cols * rows; k++) {
      const first = Math.min(...lengths.map((layer) => layer[k]!));
      if (first < Infinity && whole.codes[k]! > 32) crowd[Math.floor(first)]!++;
    }
    prints = new Map([[keyOf(ALL, dark), whole]]);
    jobs = new Map();
    canvas.width = size.width;
    canvas.height = size.height;
    left = (size.width - cols * cw) >> 1;
    drawn = new Uint16Array(cols * rows);
    ink();
    env.redraw();
    ready = false;
    void prepare();
  };

  const wait = (item: HTMLElement, name: string, on: boolean): void => {
    if (item.hasAttribute(name) !== on) item.toggleAttribute(name, on);
  };

  const front = new Float32Array(LAYERS);

  /**
   * Draws on towards `goal`, a distance from the foot, no more characters at once than the
   * browser can take in a frame. A tree that leaves stays whole under the water that covers it.
   */
  const advance = (goal: number): void => {
    if (env.calm) reached = goal;
    let room = crowd.reduce((sum, n) => sum + n, 0) / (again ? REDRAW : ARRIVE);
    while (reached < goal && room > 0) room -= crowd[reached++] ?? 0;
    if (reached >= far + CRUMBS) again = false;
  };

  await grow();

  return {
    resize: () => void grow(),
    theme: ink,
    slow: true,
    retell() {
      if (told) line.textContent = pick(told, env.lang);
    },
    frame(_time, step, shown) {
      if (!tree || !sheet || !grid) return;
      if (shown < 0.02 && reached && !env.calm) {
        // Out of sight: it grows from its foot again the next time.
        reached = 0;
        again = settled = false;
        drawn.fill(0);
        pen.clearRect(0, 0, canvas.width, canvas.height);
      }
      if (settled) {
        if (shown < 1) return;
        moving = false;
        void prepare();
        return;
      }
      moving = true;
      ready = false;
      const { cols, rows, reach } = tree;
      const { cw, ch } = grid;
      // The tree arrives from its foot, up into the crown and down into the roots.
      const whole = Math.ceil(far + CRUMBS);
      const redrawn = again;
      advance(again ? whole : Math.round(ease(clamp(shown * 1.1)) * whole));
      const arrived = reached >= whole ? Infinity : reached;
      let alive = 1;
      settled = arrived === Infinity;
      front[0] = Infinity;
      for (const self of roots) {
        const target = self.alive ? 1 : 0;
        const pace = step / (self.alive ? GROW : WITHER);
        self.grown = env.calm ? target : clamp(target, self.grown - pace, self.grown + pace);
        const tip = reach[self.layer]!;
        front[self.layer] = self.grown >= 1 ? Infinity : ease(self.grown) * (tip + CRUMBS) - CRUMBS;
        if (self.grown > 0) alive |= 1 << self.layer;
        const written = (arrived >= tip || redrawn) && (self.grown > 0.97 || !self.alive);
        wait(self.item, "data-unwritten", !written || (self.alive && self.grown <= 0.97));
        wait(self.item, "data-gone", !self.alive);
        if (self.lit) self.head = env.calm ? tip : Math.min(tip + 1, self.head + step * 420);
        else self.tail = env.calm ? self.head : damp(self.tail, self.head + 1, 6, step);
        if (self.tail > self.head) self.head = self.tail = 0;
        if (self.grown !== target || (self.lit ? self.head <= tip : self.head > 0)) settled = false;
      }

      for (let k = 0; k < cols * rows; k++) {
        let set = alive;
        let first = Infinity;
        let crumb = false;
        let lit = false;
        for (let layer = 0; layer < LAYERS; layer++) {
          const s = spans[layer]![k]!;
          if (s === Infinity) continue;
          const edge = front[layer]!;
          if (s > edge) {
            set &= ~(1 << layer);
            if (s < edge + CRUMBS && (k * 7919) % 5 < 2) crumb = true;
            continue;
          }
          if (s < first) first = s;
          const self = layer ? roots[layer - 1]! : undefined;
          if (self && s > 0 && s > self.tail && s < self.head) lit = true;
        }
        let code = 32;
        let tone = 0;
        if (first < arrived) {
          const from = printOf(set);
          code = from.codes[k]!;
          tone = from.tones[k]!;
          if (lit && code > 32 && tone < 4) tone++;
        }
        if (code === 32 && crumb && arrived === Infinity) code = CRUMB[(k * 31) % CRUMB.length]!;
        else if (code > 32 && first > arrived - CRUMBS && !redrawn) tone = 0;
        const state = (tone << 8) | code;
        if (state === drawn[k] || (code === 32 && !drawn[k])) continue;
        const x = left + (k % cols) * cw;
        const y = Math.floor(k / cols) * ch;
        if (drawn[k]) pen.clearRect(x, y, cw, ch);
        drawn[k] = code === 32 ? 0 : state;
        stamp(pen, sheet, code, tone, x, y);
      }
    },
  };
}
