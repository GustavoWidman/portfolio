/**
 * The menu of a bootloader. It waits a few seconds, and the fire on the sword is the time that
 * has passed: at the hilt, the system that is chosen starts. The rows start theirs at once.
 */
import { SYSTEMS, WAIT } from "../../../data/surtr";
import { pick } from "../../../data/types";
import { clamp, damp, mix } from "../../clock";
import { blend, monoReady, rgb, token } from "../ink";
import type { Colour } from "../ink";
import { press } from "../press";
import { BLAZE, FIRE, FOOT, HIGH, HILT, SAMPLES, SOLID } from "./sword";
import type { Art, ArtEnv } from "../art";

/** What the picture takes of the units of the solid: across, above its middle and below it. */
const [ACROSS, ABOVE, BELOW] = [2.34, 1.56, 1.86];
/** How high the fire reaches at its lowest, in its own samples. */
const EMBERS = 34;
/** Seconds the screen is dark while a system takes over. */
const DARK = 0.7;
/** The noise the fire is made of comes round after this many seconds. */
const ROUND = 3244.032;
/** The fire of a picture that stands still. */
const POSED = { time: 21.4, heat: 0.62 };

export async function mount(root: HTMLElement, env: ArtEnv): Promise<Art> {
  const canvas = root.querySelector("canvas")!;
  const scene = canvas.parentElement!;
  const rows = [...root.querySelectorAll<HTMLButtonElement>("[data-system]")];
  const seconds = root.querySelector<HTMLElement>("[data-seconds]")!;
  const up = root.querySelector<HTMLElement>("[data-up]")!;
  const again = root.querySelector<HTMLButtonElement>("[data-again]")!;
  const status = root.querySelector<HTMLElement>("[role=status]")!;
  const picture = await press(canvas, await monoReady(), BLAZE, { fragment: SOLID, name: "sword" });

  let chosen = 0;
  /** Seconds the menu has waited, or since a system was started. */
  let waited = 0;
  let started = false;
  let heat = env.calm ? POSED.heat : 0;
  let seen = 1;
  let place = new Float32Array(3);

  const choose = (i: number): void => {
    chosen = i;
    rows.forEach((row, j) => row.toggleAttribute("data-chosen", i === j));
  };
  const show = (text = ""): void => {
    root.toggleAttribute("data-started", started);
    up.textContent = text;
  };
  const menu = (): void => {
    [started, waited] = [false, 0];
    if (env.calm) heat = POSED.heat;
    choose(0);
    show();
  };
  const boot = (i: number, asked: boolean): void => {
    choose(i);
    [started, waited] = [true, 0];
    if (env.calm) heat = 0;
    const text = pick(SYSTEMS[i]!.up, env.lang);
    show(text);
    if (asked) status.textContent = text;
    // The rows are gone, and the keyboard goes on from what took their place.
    if (rows.some((row) => row === document.activeElement)) again.focus({ preventScroll: true });
  };
  rows.forEach((row, i) => {
    row.addEventListener("click", () => {
      boot(i, true);
      env.redraw();
    });
    row.addEventListener("pointerenter", () => started || choose(i));
    row.addEventListener("focus", () => started || choose(i));
  });
  again.addEventListener("click", () => {
    menu();
    rows[0]!.focus({ preventScroll: true });
    env.redraw();
  });
  choose(0);

  const theme = (): void => {
    const [bright, water, dim] = ["--fg", "--water", "--water-2"].map((name) => token(name, root));
    const tint = token("--tint", root);
    const soil = `color-mix(in oklab, ${dim} 78%, ${tint})`;
    const [dull, glowing, ...fire] = FIRE.dark.map((color, i) =>
      blend(rgb(FIRE.light[i]!), rgb(color), env.night),
    ) as [Colour, Colour, ...Colour[]];
    picture.inks([
      { color: rgb(dim!) },
      { color: rgb(water!) },
      { color: rgb(bright!), bold: true },
      { color: dull },
      { color: glowing, bold: true },
      { color: rgb(soil) },
      { color: rgb(dim!) },
      { color: dull },
      { color: glowing },
      ...fire.map((color, i) => ({ color, bold: i > 2 })),
    ]);
  };
  theme();

  const move = (step: number): void => {
    waited += step;
    if (!started) {
      heat = damp(heat, clamp(waited / WAIT), 6, step);
      seen = damp(seen, 1, 7, step);
      const left = String(Math.max(1, Math.ceil(WAIT - waited)));
      if (seconds.textContent !== left) seconds.textContent = left;
      if (waited >= WAIT) boot(chosen, false);
    } else if (waited < DARK) {
      seen = Math.max(0, seen - step * 7);
    } else {
      // The next menu finds the embers.
      heat = 0;
      seen = damp(seen, 1, 2.2, step);
    }
  };

  return {
    theme,
    retell() {
      const text = pick(SYSTEMS[chosen]!.up, env.lang);
      if (started) up.textContent = text;
      if (status.textContent) status.textContent = text;
    },
    resize(_width, _height, dpr) {
      const { clientWidth: width, clientHeight: height } = scene;
      const unit = Math.min(width / ACROSS, height / (ABOVE + BELOW));
      const wide = clamp((unit * HIGH) / 80 / 1.66, 2.6, 5);
      const at = { x: 0, y: 0, sample: 1 };
      picture.resize(width, height, dpr, wide, (gl, uniform) => {
        at.sample = height / (picture.rows * 5);
        at.x = picture.cols * 1.5;
        at.y = (BELOW * unit) / at.sample;
        gl.uniform3f(uniform("view"), at.x, at.y, at.sample / unit);
      });
      const own = (unit * HIGH) / SAMPLES / at.sample;
      place = new Float32Array([at.x + FOOT[0] * own, at.y + FOOT[1] * own, own]);
    },
    frame(time, step, shown) {
      if (!env.calm) {
        // Out of sight: the next visit begins with the menu.
        if (shown < 0.03) {
          if (started || waited) menu();
          [heat, seen] = [0, 1];
        } else if (shown >= 1 || started || waited) move(step);
      }
      picture.print((gl, at) => {
        gl.uniform1f(at("time"), env.calm ? POSED.time : time % ROUND);
        gl.uniform3fv(at("place"), place);
        gl.uniform2f(at("heat"), mix(EMBERS, HILT, heat), seen);
        gl.uniform1f(at("paper"), 1 - env.night);
      });
    },
  };
}
