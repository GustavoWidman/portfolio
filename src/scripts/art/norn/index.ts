import { NORN_LINES, SERVICES } from "../../../data/norn";
import { pick } from "../../../data/types";
import { clamp, damp } from "../../clock";
import { monoReady, token } from "../ink";
import { labelsFor } from "./labels";
import { drawSheet, stamp } from "./sheet";
import { ALL, LAYERS, paint, plant, print } from "./tree";
import type { Art, ArtEnv } from "../art";
import type { Sheet } from "./sheet";
import type { Print, Tree } from "./tree";

/** Seconds a root takes to wither and to grow back. */
const WITHER = 1.5;
const GROW = 1.9;
/** Crumbs beyond the front of a moving root, in samples. */
const CRUMBS = 16;
const CRUMB = [46, 39, 44, 96, 46, 58];

const ease = (t: number): number => t * t * (3 - 2 * t);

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
  const pen = canvas.getContext("2d")!;
  const font = await monoReady();

  let tree: Tree | undefined;
  let sheet: Sheet | undefined;
  let ratio = 1;
  let left = 0;
  let spans: Float32Array[] = [];
  let drawn = new Uint16Array(0);
  /** Nothing moves: the last frame is the picture. */
  let settled = false;
  let rest = 0;
  /** The engraving for every set of living roots met so far. */
  const prints = new Map<number, Print>();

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
      line.textContent = pick(
        self.alive ? NORN_LINES.back(service) : NORN_LINES.gone(service),
        env.lang,
      );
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
    if (!tree || !sheet) return undefined;
    const box = canvas.getBoundingClientRect();
    const col = Math.floor(((event.clientX - box.left) * ratio - left) / sheet.cw);
    const row = Math.floor(((event.clientY - box.top) * ratio) / sheet.ch);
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

  const printOf = (alive: number): Print => {
    let known = prints.get(alive);
    if (!known) {
      known = print(paint(tree!, alive, env.dark), tree!.cols, tree!.rows);
      prints.set(alive, known);
    }
    return known;
  };

  const ink = (): void => {
    if (!tree) return;
    const cw = sheet!.cw;
    sheet = drawSheet(cw, sheet!.ch, font, [
      { color: `color-mix(in oklab, ${token("--water", root)} 62%, ${token("--tint", root)})` },
      { color: `color-mix(in oklab, ${token("--water", root)} 82%, ${token("--tint", root)})` },
      { color: token("--water", root) },
      { color: token("--fg", root), bold: true },
      { color: token("--fg", root), bold: true },
    ]);
    prints.clear();
    spans = Array.from({ length: LAYERS }, () =>
      new Float32Array(tree!.cols * tree!.rows).fill(Infinity),
    );
    prints.set(ALL, print(paint(tree, ALL, env.dark, spans), tree.cols, tree.rows));
    drawn = new Uint16Array(tree.cols * tree.rows);
    settled = false;
    pen.clearRect(0, 0, canvas.width, canvas.height);
  };

  const wait = (item: HTMLElement, name: string, on: boolean): void => {
    if (item.hasAttribute(name) !== on) item.toggleAttribute(name, on);
  };

  const front = new Float32Array(LAYERS);

  return {
    resize(_width, _height, dpr) {
      const width = picture.clientWidth;
      const height = picture.clientHeight;
      const wide = width > 560;
      ratio = Math.min(dpr, 2);
      const target = wide ? (ratio > 1.4 ? 4.8 : 5.4) : width / 84;
      const cw = Math.max(4, Math.round(target * ratio));
      const ch = Math.round((cw * 5) / 3);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const cols = Math.floor(canvas.width / cw);
      const rows = Math.floor(canvas.height / ch);
      left = (canvas.width - cols * cw) >> 1;
      tree = plant(cols, rows, wide, labelsFor(cw / ratio, wide));
      sheet = { canvas, cw, ch };
      ink();
    },
    theme: ink,
    frame(_time, step, shown) {
      if (!tree || !sheet) return;
      if (settled && shown >= 1) {
        // While nothing moves, engrave what the next press will show.
        if (++rest % 20 === 0 && rest <= 20 * roots.length) {
          let next = 1;
          roots.forEach(
            (self, k) => (next |= Number(self.alive !== (k === rest / 20 - 1)) << self.layer),
          );
          printOf(next);
        }
        return;
      }
      rest = 0;
      const { cols, rows, reach } = tree;
      const { cw, ch } = sheet;
      const far = Math.max(...reach);
      // The tree arrives from its foot, up into the crown and down into the roots.
      const arrived = shown >= 1 ? Infinity : ease(clamp(shown * 1.1)) * (far + CRUMBS);
      let alive = 1;
      settled = shown >= 1;
      front[0] = Infinity;
      for (const self of roots) {
        const target = self.alive ? 1 : 0;
        const pace = step / (self.alive ? GROW : WITHER);
        self.grown = env.calm ? target : clamp(target, self.grown - pace, self.grown + pace);
        const tip = reach[self.layer]!;
        front[self.layer] = self.grown >= 1 ? Infinity : ease(self.grown) * (tip + CRUMBS) - CRUMBS;
        if (self.grown > 0) alive |= 1 << self.layer;
        const written = arrived >= tip && (self.grown > 0.97 || !self.alive);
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
        else if (code > 32 && first > arrived - CRUMBS) tone = 0;
        const state = (tone << 8) | code;
        if (state === drawn[k] || (code === 32 && !drawn[k])) continue;
        drawn[k] = code === 32 ? 0 : state;
        const x = left + (k % cols) * cw;
        const y = Math.floor(k / cols) * ch;
        pen.clearRect(x, y, cw, ch);
        stamp(pen, sheet, code, tone, x, y);
      }
    },
  };
}
