import { clamp } from "../../clock";
import { spare } from "../../spare";
import { monoReady, token } from "../ink";
import { random } from "../norn/engrave";
import { drawSheet, stamp } from "../norn/sheet";
import { PATCHES, inkMushroom, marbling, planCluster } from "./cluster";
import { hex, lsh256 } from "./lsh";
import type { Art, ArtEnv } from "../art";
import type { Sheet } from "../norn/sheet";
import type { Marbling, Mushroom } from "./cluster";

/** Seconds one cap takes to rearrange, and between one cap and the next. */
const CHANGE = 0.62;
const APART = 0.055;
/** Characters of the digest that are shown. */
const SHOWN = 16;

interface Plant {
  m: Mushroom;
  /** The mushroom in characters on its own ground, a row of the picture per row. */
  sprite: HTMLCanvasElement;
  pen: CanvasRenderingContext2D;
  ground: Path2D;
  from: Marbling;
  to: Marbling;
  now: Marbling;
  /** Time since its caps began to change; above CHANGE it rests. */
  since: number;
  /** Sideways push at the top, in device pixels, and its speed. */
  push: number;
  speed: number;
  phase: number;
  /** Middle of the cap, in device pixels. */
  x: number;
  y: number;
}

const ease = (t: number): number => 1 - (1 - t) ** 3;

export async function mount(root: HTMLElement, env: ArtEnv): Promise<Art> {
  const picture = root.querySelector<HTMLElement>(".shimeji__picture")!;
  const canvas = root.querySelector("canvas")!;
  const input = root.querySelector("input")!;
  const output = root.querySelector("output")!;
  const button = root.querySelector("button")!;
  const chart = root.querySelector<HTMLElement>(".shimeji__chart")!;
  const pen = canvas.getContext("2d")!;
  const font = await monoReady();
  const encoder = new TextEncoder();
  const dice = random(Date.now());

  const first = input.defaultValue;
  let digest = lsh256(encoder.encode(first));
  let plants: Plant[] = [];
  let sheet: Sheet | undefined;
  let left = 0;
  let top = 0;
  let turn = 0;
  let grown = -1;
  let pointer: { x: number; y: number } | undefined;
  let ratio = 1;
  /** Counts the clusters begun; only the last one is finished. */
  let crop = 0;

  /** Copies the characters of a mushroom to its sprite, on ground the colour of the panel. */
  const print = (plant: Plant): void => {
    const { m, sprite } = plant;
    const { cw, ch } = sheet!;
    plant.pen.clearRect(0, 0, sprite.width, sprite.height);
    plant.pen.fillStyle = token("--tint", root);
    plant.pen.fill(plant.ground);
    for (let c = 0; c < m.codes.length; c++)
      if (m.solid[c])
        stamp(
          plant.pen,
          sheet!,
          m.codes[c]!,
          m.tones[c]!,
          (c % m.cols) * cw,
          Math.floor(c / m.cols) * ch,
        );
  };

  const paint = (plant: Plant): void => {
    inkMushroom(plant.m, plant.now, env.dark, true);
    print(plant);
  };

  /** Cuts the characters in the colours of the theme. */
  const cut = (): void => {
    const water = token("--water", root);
    const tint = token("--tint", root);
    const fg = token("--fg", root);
    sheet = drawSheet(sheet!.cw, sheet!.ch, font, [
      { color: `color-mix(in oklab, ${water} 72%, ${tint})` },
      { color: `color-mix(in oklab, ${water} 90%, ${tint})` },
      { color: water },
      { color: fg, bold: true },
    ]);
  };

  const ink = (): void => {
    if (!sheet) return;
    cut();
    plants.forEach(paint);
    grown = -1;
  };

  /** Grows the cluster for this many characters, a mushroom at a time so the page keeps moving. */
  const plant = async (cols: number, rows: number, wide: boolean): Promise<void> => {
    const mine = ++crop;
    const word = digest;
    const { dark } = env;
    const ready: Plant[] = [];
    cut();
    for (const [id, seed] of planCluster(cols, rows, wide).entries()) {
      if (id) await spare();
      if (mine !== crop) return; // the picture changed size in the meantime
      const { cw, ch } = sheet!;
      const m = seed();
      const sprite = document.createElement("canvas");
      sprite.width = m.cols * cw;
      sprite.height = m.rows * ch;
      const ground = new Path2D();
      for (let c = 0; c < m.solid.length; c++)
        if (m.solid[c]) ground.rect((c % m.cols) * cw, Math.floor(c / m.cols) * ch, cw, ch);
      const now = marbling(word, id);
      const one: Plant = {
        m,
        sprite,
        pen: sprite.getContext("2d")!,
        ground,
        from: now.slice(),
        to: now.slice(),
        now,
        since: CHANGE,
        push: 0,
        speed: 0,
        phase: id * 1.7,
        x: left + (m.col + m.cols / 2) * cw,
        y: top + m.row * ch + ch * 5,
      };
      paint(one);
      ready.push(one);
    }
    plants = ready;
    grown = -1;
    if (dark !== env.dark) ink();
    if (word !== digest) grow(input.value);
    env.redraw();
  };

  const grow = (word: string): void => {
    digest = lsh256(encoder.encode(word));
    output.textContent = hex(digest).slice(0, SHOWN);
    input.style.width = `${Math.max(1, word.length)}ch`;
    plants.forEach((plant, id) => {
      plant.from.set(plant.now);
      plant.to = marbling(digest, id);
      plant.since = env.calm ? CHANGE : -id * APART;
    });
    env.redraw();
  };

  const changeLetter = (): void => {
    const word = input.value || first;
    const at = Math.floor(dice() * word.length);
    const old = word.charCodeAt(at);
    let next = old;
    while (next === old) next = 97 + Math.floor(dice() * 26);
    input.value = word.slice(0, at) + String.fromCharCode(next) + word.slice(at + 1);
    grow(input.value);
  };

  // A browser may bring back the word of an earlier visit.
  input.value = first;
  input.readOnly = false;
  button.hidden = false;
  input.addEventListener("input", () => {
    const word = input.value.toLowerCase();
    if (word !== input.value) input.value = word;
    grow(word);
  });
  input.addEventListener("keydown", (event) => event.key === "Enter" && input.blur());
  button.addEventListener("click", changeLetter);
  canvas.addEventListener("click", changeLetter);
  const point = (event: PointerEvent): void => {
    const box = canvas.getBoundingClientRect();
    pointer = { x: (event.clientX - box.left) * ratio, y: (event.clientY - box.top) * ratio };
  };
  canvas.addEventListener("pointermove", point, { passive: true });
  canvas.addEventListener("pointerdown", point, { passive: true });
  for (const name of ["pointerleave", "pointercancel"] as const)
    canvas.addEventListener(name, () => (pointer = undefined));

  return {
    resize(_width, _height, dpr) {
      const width = picture.clientWidth;
      const height = picture.clientHeight;
      if (!width || !height) return;
      const wide = width > 560;
      ratio = Math.min(dpr, wide ? 2 : 3);
      const cw = Math.max(4, Math.round((wide ? (ratio > 1.4 ? 5 : 5.4) : 3.9) * ratio));
      const ch = Math.round((cw * 5) / 3);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const cols = Math.floor(canvas.width / cw);
      const rows = Math.floor(canvas.height / ch);
      left = (canvas.width - cols * cw) >> 1;
      top = canvas.height - rows * ch;
      sheet = { canvas, cw, ch };
      plants = [];
      void plant(cols, rows, wide);
    },
    theme: ink,
    frame(time, step, shown) {
      if (!sheet) return;
      const { cw, ch } = sheet;
      // A few caps per frame: the change is a flicker of characters, not a glide.
      turn = (turn + 1) % 3;
      let moving = grown < 1 || shown < 1 || env.calm;
      plants.forEach((plant, id) => {
        if (
          plant.since < CHANGE ||
          (env.calm && plant.since === CHANGE && plant.now[0] !== plant.to[0])
        ) {
          const before = plant.since;
          plant.since = Math.min(CHANGE, plant.since + step);
          if (before <= 0 && plant.since > 0) plant.speed += (id % 2 ? 1 : -1) * 26 * ratio;
          if (plant.since > 0 && (id % 3 === turn || plant.since === CHANGE)) {
            const t = env.calm ? 1 : ease(plant.since / CHANGE);
            for (let k = 0; k < PATCHES * 3; k++)
              plant.now[k] = plant.from[k]! + (plant.to[k]! - plant.from[k]!) * t;
            inkMushroom(plant.m, plant.now, env.dark, false);
            print(plant);
          }
          moving = true;
        }
        if (env.calm) {
          plant.push = plant.speed = 0;
          return;
        }
        // A breath of wind, and room for the pointer.
        let aim =
          Math.sin(time * 0.62 + plant.phase) * 1.5 * ratio +
          Math.sin(time * 0.23 - plant.x * 0.004) * 1.4 * ratio;
        if (pointer) {
          const dx = plant.x - pointer.x;
          const dy = plant.y - pointer.y;
          const room = 150 * ratio;
          const near = Math.exp(-(dx * dx + dy * dy) / (room * room));
          aim +=
            (dx >= 0 ? 1 : -1) *
            near *
            15 *
            ratio *
            Math.min(1, 0.35 + Math.abs(dx) / (40 * ratio));
        }
        plant.speed += ((aim - plant.push) * 46 - plant.speed * 8.5) * step;
        plant.push += plant.speed * step;
        moving = true;
      });
      if (!moving) return;
      if (grown !== shown)
        chart.style.setProperty(
          "--grown",
          String(env.calm ? 1 : ease(clamp((shown - 0.35) / 0.65))),
        );
      grown = shown;
      pen.clearRect(0, 0, canvas.width, canvas.height);
      const last = plants.length - 1;
      plants.forEach(({ m, sprite, push }, id) => {
        // Front ones come up first; each rises out of the line below.
        const wait = ((last - id) / last) * 0.45;
        const up = env.calm ? 1 : ease(clamp((shown - wait) / 0.55));
        if (up <= 0) return;
        const sunk = Math.round((1 - up) * m.rows * ch);
        const x = left + m.col * cw;
        for (let row = 0; row < m.rows; row++) {
          const y = top + (m.row + row) * ch + sunk;
          if (y >= canvas.height) break;
          const bend = push * ((m.rows - row) / m.rows) ** 1.7;
          pen.drawImage(sprite, 0, row * ch, sprite.width, ch, x + bend, y, sprite.width, ch);
        }
      });
    },
  };
}
