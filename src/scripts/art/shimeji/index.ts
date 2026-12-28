import { clamp } from "../../clock";
import { breather, brisk, idler, spare } from "../../spare";
import { monoReady, token } from "../ink";
import { finish, random, unhurried } from "../norn/engrave";
import { drawSheet, stamp } from "../norn/sheet";
import { PATCHES, faceOf, inkMushroom, marbling, planCluster } from "./cluster";
import { hex, lsh256 } from "./lsh";
import type { Art, ArtEnv } from "../art";
import type { Sheet } from "../norn/sheet";
import type { Face, Marbling, Mushroom } from "./cluster";

/** Seconds one cap takes to rearrange, and between one cap and the next. */
const CHANGE = 0.62;
const APART = 0.055;
/** Characters of the digest that are shown. */
const SHOWN = 16;
/** The least push that shows, in device pixels: the wind alone does not need every frame. */
const STIR = 0.06;

/** Size of the picture and of its characters, in device pixels. */
interface Grid {
  width: number;
  height: number;
  wide: boolean;
  ratio: number;
  cw: number;
  ch: number;
}

/** A mushroom in characters on its own ground, a row of the picture per row. */
interface Sprite {
  sprite: HTMLCanvasElement;
  pen: CanvasRenderingContext2D;
  /** What it holds, a character and its tone per cell. */
  printed: Uint16Array;
}

/** The characters cut in the colours of a theme, and the ground they stand on. */
interface Look {
  sheet: Sheet;
  tint: string;
}

interface Plant extends Sprite {
  m: Mushroom;
  /** Inked for the light and for the dark theme; `late` when its caps are of an earlier word. */
  faces: readonly [light: Face, dark: Face];
  late: [light: boolean, dark: boolean];
  from: Marbling;
  to: Marbling;
  now: Marbling;
  /** Time since its caps began to change; above CHANGE it rests. */
  since: number;
  /** Sideways push at the top, in device pixels, and its speed. */
  push: number;
  speed: number;
  /** The push it was last drawn with. */
  drawn: number;
  phase: number;
  /** Middle of the cap, in device pixels. */
  x: number;
  y: number;
}

function spriteOf({ cols, rows, solid }: Mushroom, { cw, ch }: Grid): Sprite {
  const sprite = document.createElement("canvas");
  sprite.width = cols * cw;
  sprite.height = rows * ch;
  return { sprite, pen: sprite.getContext("2d")!, printed: new Uint16Array(solid.length) };
}

const ease = (t: number): number => 1 - (1 - t) ** 3;

export async function mount(root: HTMLElement, env: ArtEnv): Promise<Art> {
  const picture = root.querySelector<HTMLElement>(".shimeji__picture")!;
  const canvas = root.querySelector("canvas")!;
  const input = root.querySelector("input")!;
  const output = root.querySelector("output")!;
  const soil = root.querySelector(".shimeji__soil")!;
  const button = root.querySelector("button")!;
  const chart = root.querySelector<HTMLElement>(".bars")!;
  const pen = canvas.getContext("2d")!;
  const font = await monoReady();
  const encoder = new TextEncoder();
  const dice = random(Date.now());

  const first = input.defaultValue;
  let digest = lsh256(encoder.encode(first));
  let plants: Plant[] = [];
  let look: Look | undefined;
  let grid: Grid | undefined;
  let left = 0;
  let top = 0;
  let turn = 0;
  let grown = -1;
  let pointer: { x: number; y: number } | undefined;
  /** Counts the clusters begun; only the last one is finished. */
  let crop = 0;
  /** Counts the changes of theme, in the same way. */
  let dusk = 0;
  let resting = false;

  /** Copies the characters that changed to a sprite, on ground the colour of the panel. */
  const print = ({ m, faces }: Plant, { pen: to, printed }: Sprite, { sheet, tint }: Look) => {
    const { codes, tones } = faces[env.dark ? 1 : 0];
    const { cw, ch } = sheet;
    to.fillStyle = tint;
    for (let c = 0; c < codes.length; c++) {
      const now = (tones[c]! << 8) | codes[c]!;
      if (!m.solid[c] || now === printed[c]) continue;
      printed[c] = now;
      const x = (c % m.cols) * cw;
      const y = Math.floor(c / m.cols) * ch;
      to.fillRect(x, y, cw, ch);
      stamp(to, sheet, codes[c]!, tones[c]!, x, y);
    }
  };

  /** Cuts the characters in the colours of the theme. */
  const cut = ({ cw, ch }: Grid): Look => {
    const water = token("--water", root);
    const fg = token("--fg", root);
    const tint = token("--tint", root);
    const sheet = drawSheet(cw, ch, font, [
      { color: `color-mix(in oklab, ${water} 72%, ${tint})` },
      { color: `color-mix(in oklab, ${water} 90%, ${tint})` },
      { color: water },
      { color: fg, bold: true },
    ]);
    return { sheet, tint };
  };

  /** Prints every sprite again in the colours of the theme; until all are done the old ones serve. */
  const ink = async (): Promise<void> => {
    const mine = ++dusk;
    if (!grid) return;
    const breathe = brisk();
    const all = plants;
    const fresh = cut(grid);
    const face = env.dark ? 1 : 0;
    const sprites: Sprite[] = [];
    for (const plant of all) {
      await breathe();
      if (mine !== dusk || all !== plants || env.signal.aborted) return;
      if (plant.late[face]) finish(inkMushroom(plant.m, plant.faces[face], plant.now, false));
      plant.late[face] = false;
      const sprite = spriteOf(plant.m, grid);
      print(plant, sprite, fresh);
      sprites.push(sprite);
    }
    look = fresh;
    all.forEach((plant, i) => {
      plant.sprite.width = 0;
      Object.assign(plant, sprites[i]);
      // Its caps may have changed since.
      print(plant, plant, fresh);
    });
    grown = -1;
    env.redraw();
  };

  /** Inks the caps for the other theme while nothing but the wind moves. */
  const prepare = async (): Promise<void> => {
    if (resting) return;
    resting = true;
    await spare();
    const rest = idler();
    const other = env.dark ? 0 : 1;
    for (const plant of plants) {
      const over = (): boolean => env.signal.aborted || plant.since < CHANGE;
      if (over()) break;
      if (!plant.late[other]) continue;
      plant.late[other] = false;
      let done = false;
      await unhurried(
        (function* () {
          yield* inkMushroom(plant.m, plant.faces[other], plant.now, false);
          done = true;
        })(),
        rest,
        over,
      );
      if (!done) plant.late[other] = true;
    }
    resting = false;
  };

  const measure = (): Grid | undefined => {
    const { clientWidth, clientHeight } = picture;
    if (!clientWidth || !clientHeight) return undefined;
    const wide = clientWidth > 560;
    const ratio = Math.min(devicePixelRatio || 1, wide ? 2 : 3);
    const cw = Math.max(4, Math.round((wide ? (ratio > 1.4 ? 5 : 5.4) : 3.9) * ratio));
    return {
      width: Math.round(clientWidth * ratio),
      height: Math.round(clientHeight * ratio),
      wide,
      ratio,
      cw,
      ch: Math.round((cw * 5) / 3),
    };
  };

  /** Grows the cluster for the size of the picture; the last one stays until it is ready. */
  const raise = async (): Promise<void> => {
    const size = measure();
    if (!size || (size.width === grid?.width && size.height === grid.height)) return;
    const mine = ++crop;
    const over = (): boolean => env.signal.aborted || mine !== crop;
    const breathe = breather();
    const { cw, ch } = size;
    const word = digest;
    const cols = Math.floor(size.width / cw);
    const rows = Math.floor(size.height / ch);
    const from = (size.width - cols * cw) >> 1;
    const above = size.height - rows * ch;
    const ready: Plant[] = [];
    for (const [id, seed] of planCluster(cols, rows, size.wide).entries()) {
      const m = await unhurried(seed, breathe, over);
      if (!m) return;
      const now = marbling(word, id);
      const faces = [faceOf(m, false), faceOf(m, true)] as const;
      for (const face of faces) {
        await unhurried(inkMushroom(m, face, now, true), breathe, over);
        if (over()) return;
      }
      ready.push({
        ...spriteOf(m, size),
        m,
        faces,
        late: [false, false],
        from: now.slice(),
        to: now.slice(),
        now,
        since: CHANGE,
        push: 0,
        speed: 0,
        drawn: 0,
        phase: id * 1.7,
        x: from + (m.col + m.cols / 2) * cw,
        y: above + m.row * ch + ch * 5,
      });
    }
    await breathe();
    if (over()) return;
    const theme = dusk;
    const fresh = cut(size);
    for (const plant of ready) {
      print(plant, plant, fresh);
      await breathe();
      if (over()) return;
    }
    look = fresh;
    grid = size;
    plants = ready;
    left = from;
    top = above;
    canvas.width = size.width;
    canvas.height = size.height;
    grown = -1;
    if (theme !== dusk) void ink();
    if (word !== digest) grow(input.value);
    env.redraw();
  };

  const grow = (word: string): void => {
    digest = lsh256(encoder.encode(word));
    soil.textContent = hex(digest);
    output.textContent = soil.textContent.slice(0, SHOWN);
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
    const ratio = grid?.ratio ?? 1;
    pointer = { x: (event.clientX - box.left) * ratio, y: (event.clientY - box.top) * ratio };
  };
  canvas.addEventListener("pointermove", point, { passive: true });
  canvas.addEventListener("pointerdown", point, { passive: true });
  for (const name of ["pointerleave", "pointercancel"] as const)
    canvas.addEventListener(name, () => (pointer = undefined));

  await raise();

  return {
    resize: () => void raise(),
    theme: () => void ink(),
    frame(time, step, shown) {
      if (!grid) return;
      const { ratio, cw, ch } = grid;
      const face = env.dark ? 1 : 0;
      // A few caps per frame: the change is a flicker of characters, not a glide.
      turn = (turn + 1) % 3;
      let changing = false;
      let moving = grown < 1 || shown < 1 || !step;
      for (let id = 0; id < plants.length; id++) {
        const plant = plants[id]!;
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
            finish(inkMushroom(plant.m, plant.faces[face], plant.now, false));
            plant.late[1 - face] = true;
            print(plant, plant, look!);
          }
          changing = moving = true;
        }
        if (env.calm) {
          plant.push = plant.speed = 0;
          continue;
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
        if (Math.abs(plant.push - plant.drawn) > STIR) moving = true;
      }
      if (!changing && shown >= 1 && plants.some(({ late }) => late[1 - face])) void prepare();
      if (!moving) return;
      if (grown !== shown)
        chart.style.setProperty(
          "--grown",
          String(env.calm ? 1 : ease(clamp((shown - 0.35) / 0.65))),
        );
      grown = shown;
      pen.clearRect(0, 0, canvas.width, canvas.height);
      const last = plants.length - 1;
      for (let id = 0; id <= last; id++) {
        const plant = plants[id]!;
        const { m, sprite, push } = plant;
        plant.drawn = push;
        // Front ones come up first; each rises out of the line below.
        const wait = ((last - id) / last) * 0.45;
        const up = env.calm ? 1 : ease(clamp((shown - wait) / 0.55));
        if (up <= 0) continue;
        const sunk = Math.round((1 - up) * m.rows * ch);
        const x = left + m.col * cw;
        for (let row = 0; row < m.rows; row++) {
          const y = top + (m.row + row) * ch + sunk;
          if (y >= canvas.height) break;
          const bend = push * ((m.rows - row) / m.rows) ** 1.7;
          pen.drawImage(sprite, 0, row * ch, sprite.width, ch, x + bend, y, sprite.width, ch);
        }
      }
    },
  };
}
