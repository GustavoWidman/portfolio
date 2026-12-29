/**
 * A bridge that is opened and closed with the command that does it. It opens by itself when it
 * comes on stage, its two days go by in under a minute, and then it closes itself.
 */
import { BIFROST, COMMANDS, FIRST, HOURS, ZONE, nameBridge } from "../../../data/bifrost";
import { pick } from "../../../data/types";
import { clamp, damp, mix } from "../../clock";
import { blend, monoReady, rgb, token } from "../ink";
import type { Colour } from "../ink";
import { press } from "../press";
import { COLOURS, LIGHT } from "./light";
import type { Localized } from "../../../data/types";
import type { Art, ArtEnv } from "../art";

/** Seconds before the first bridge opens, and the beam needs to come down. */
const PAUSE = 0.7;
const FALL = 0.26;
/** The mark glows this far, in its own lengths. */
const REACH = 4.3;
/** What the mark takes, across and below its middle, and the beam's height at least. */
const [ACROSS, BELOW, ABOVE] = [6.9, 1.05, 2.5];

export async function mount(root: HTMLElement, env: ArtEnv): Promise<Art> {
  const canvas = root.querySelector("canvas")!;
  const scene = canvas.parentElement!;
  const button = root.querySelector("button")!;
  const command = root.querySelector<HTMLElement>("[data-command]")!;
  const answer = root.querySelector<HTMLElement>("[data-answer]")!;
  const left = root.querySelector<HTMLElement>("[data-left]")!;
  const status = root.querySelector<HTMLElement>("[role=status]")!;
  const picture = await press(canvas, await monoReady(), LIGHT);

  let open = env.calm;
  /** Seconds since the bridge was opened or closed. */
  let since = env.calm ? HOURS / 2 : 0;
  /** Seconds the picture has been whole without a bridge being asked for. */
  let waited = 0;
  let asked = env.calm;
  let name = FIRST;
  let hours = -1;
  /** How wide the beam is and how high its lower end, how far the mark glows, and the sparks. */
  let [wide, low, glow, sparks] = env.calm ? [1, 0, REACH, 0.7] : [0, 9, 0, 0];
  let place = new Float32Array(3);
  let [fade, over] = [0, 1];

  let told: Localized | undefined;
  const remaining = (hours: number): string =>
    pick(BIFROST.left, env.lang).replace("{h}", String(hours));
  const say = (text: Localized, aloud: boolean): void => {
    told = text;
    answer.textContent = open ? `${name}.${ZONE}` : pick(text, env.lang);
    command.textContent = open ? COMMANDS.close(name) : COMMANDS.open;
    if (aloud) status.textContent = pick(text, env.lang);
    left.textContent = open && hours >= 0 ? remaining(hours) : "";
    hours = -1;
  };
  const turn = (to: boolean, text: Localized, aloud: boolean): void => {
    if (to && asked) name = nameBridge();
    asked = true;
    open = to;
    since = 0;
    say(text, aloud);
  };
  button.addEventListener("click", () => {
    turn(!open, open ? BIFROST.closed : BIFROST.open, true);
    if (env.calm) [wide, low, glow, sparks] = open ? [1, 0, REACH, 0.7] : [0, 9, 0, 0];
    env.redraw();
  });
  if (!env.calm) say(BIFROST.shut, false);

  const theme = (): void => {
    const now = (i: number, k: 0 | 1): Colour =>
      blend(rgb(COLOURS.light[i]![k]), rgb(COLOURS.dark[i]![k]), env.night);
    picture.inks([
      ...COLOURS.dark.flatMap((_, i) => [{ color: now(i, 0) }, { color: now(i, 1), bold: true }]),
      { color: rgb(token("--fg", root)), bold: true },
      { color: rgb(token("--water-2", root)) },
    ]);
  };
  theme();

  const move = (step: number): void => {
    since += step;
    if (open) {
      const falling = clamp(since / FALL);
      low = mix(9, 0, falling * falling);
      wide = since < FALL ? 0.5 : damp(wide < 0.6 ? 1.5 : wide, 1, 4, step);
      if (since < FALL) return;
      glow = damp(glow, REACH, 3.2, step);
      sparks = damp(sparks, since < FALL + 0.4 ? 1.3 : 0.7, 6, step);
      if (since >= HOURS) turn(false, BIFROST.over, false);
    } else {
      wide = Math.max(0, wide - step * 2.4);
      low = Math.min(9, low + step * (1 + since * 14));
      sparks = Math.max(0, sparks - step * 3);
      glow = damp(glow, -0.2, 2.6, step);
    }
  };

  const draw = (time: number): void =>
    picture.print((gl, at) => {
      gl.uniform1f(at("time"), env.calm ? 12 : time % 3000);
      gl.uniform3fv(at("place"), place);
      gl.uniform4f(at("beam"), low, wide, fade, over);
      gl.uniform2f(at("heat"), glow, sparks);
    });

  return {
    theme,
    retell: () => told && say(told, status.textContent !== ""),
    resize(width, _height, dpr) {
      // Beside the text the beam comes down from the top of the window.
      const panel = root.closest("[data-panel]");
      const above = panel && innerWidth > 720 && !env.calm;
      const sky = above
        ? Math.max(0, root.getBoundingClientRect().top - panel.getBoundingClientRect().top)
        : 0;
      root.style.setProperty("--sky", `${Math.round(sky)}px`);
      const height = scene.clientHeight + sky;
      picture.resize(width, height, dpr, width > 560 ? 4.6 : clamp(width / 84, 3.6, 4.6));
      const unit = Math.min(width / ACROSS, scene.clientHeight / (BELOW + ABOVE));
      const sample = height / (picture.rows * 5);
      place = new Float32Array([(picture.cols * 3) / 2, (BELOW * unit) / sample, sample / unit]);
      const top = height / unit - BELOW;
      [fade, over] = sky ? [top + 1, 1] : [top - 1.1, 1.1];
    },
    frame(time, step, shown) {
      if (!env.calm) {
        if (shown < 0.03) {
          // Out of sight: the next visit begins with the command.
          [open, asked, since, waited, name] = [false, false, 0, 0, FIRST];
          [wide, low, glow, sparks] = [0, 9, 0, 0];
          say(BIFROST.shut, false);
        } else if (!asked && shown >= 1) {
          waited += step;
          if (waited > PAUSE) turn(true, BIFROST.open, false);
        }
        move(step);
      }
      if (open) {
        const now = Math.max(0, HOURS - Math.floor(since));
        if (now !== hours) {
          hours = now;
          left.textContent = remaining(now);
        }
      }
      draw(time);
    },
  };
}
