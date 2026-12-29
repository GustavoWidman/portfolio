import { fleet as place, frame, MAST, VIEW } from "../../../data/coeus";
import type { Machine } from "../../../data/coeus";
import type { CoeusWords } from "../../../data/coeus-words";
import { clamp, damp, mix, smoothstep } from "../../clock";
import { breather } from "../../spare";
import type { Art, ArtEnv } from "../art";
import { monoReady } from "../ink";
import { link } from "../link";
import { pace } from "../pace";
import { Fleet } from "./fleet";
import {
  blend,
  context,
  inks,
  instances,
  RAMP,
  settle,
  sheet,
  speaker,
  square,
  Threads,
  THREADS,
} from "./gl";
import type { Colour } from "./gl";
import type { Program } from "../link";
import { WALLS, WATER } from "./shaders";

const MAST_ID = 7;
const RINGS = 4;
const WALL = 10;
const ROPE_GLYPH = "-".charCodeAt(0);
const PULSE_GLYPH = "o".charCodeAt(0);

/** Seconds a status line stays before the next may take its place. */
const DWELL = 1.9;

/** The line of one machine: how far it hangs, and the hum left in it after a jerk. */
interface Line {
  sag: number;
  speed: number;
  hum: number;
  dim: number;
  bob: number;
  bobSpeed: number;
  warm: number;
}

export async function mount(root: HTMLElement, env: ArtEnv): Promise<Art> {
  const family = await monoReady();
  const canvas = root.querySelector("canvas")!;
  const racks = [...root.querySelectorAll<HTMLButtonElement>("[data-rack]")];
  const tags = racks.map((rack) => rack.querySelector<HTMLElement>("i")!);
  const breathe = breather();
  const gl = context(canvas);
  await breathe();
  const linking = link(gl, [WALLS, WATER, THREADS]);
  sheet(gl, family);
  const [walls, water, strings] = (await linking) as [Program, Program, Program];
  const quad = square(gl);
  const threads = new Threads(gl, strings, quad, 900);
  const wall = instances(gl, quad, [4, 4, 2]);
  const flat = instances(gl, quad, [1]);
  for (const shader of [walls, water]) {
    shader.use();
    gl.uniform1fv(shader.at("ramp"), RAMP);
    gl.uniform4f(shader.at("cam"), VIEW.ca, VIEW.sa, VIEW.cp, VIEW.sp);
  }

  const words = JSON.parse(root.dataset.words!) as CoeusWords;
  let machines: Machine[] = [];
  let model!: Fleet;
  let width = 0;
  let view = { ox: 0, oy: 0, s: 1 };
  let faces = 0;
  const at = new Float32Array(32);
  const load = new Float32Array(32);
  const sign = new Float32Array(32);
  const halves = new Float32Array(16);
  const rings = new Float32Array(RINGS * 4);
  let nextRing = 0;
  const lines: Line[] = racks.map(() => ({
    sag: 0.07,
    speed: 0,
    hum: 0,
    dim: 0,
    bob: 0,
    bobSpeed: 0,
    warm: 0,
  }));
  const shownTag = racks.map(() => "");
  let over = -1;
  let busy = false;
  /** The last frame asked for. */
  let arrived = false;
  let moment = 0;
  let seen = 1;
  const due = pace();

  const status = root.querySelector<HTMLElement>("[data-say]")!;
  const spoken = root.querySelector<HTMLElement>("[role=status]")!;
  const speak = speaker(spoken, env.signal);
  // Every line gets time to be read; of those that pile up, the oldest is dropped.
  const queue: (() => string)[] = [];
  let told: (() => string) | undefined;
  let dwell = 0;
  const say = (line: () => string, aloud: boolean): void => {
    queue.push(line);
    if (queue.length > (env.calm ? 1 : 2)) queue.shift();
    if (aloud) speak(line());
  };
  const tell = (step: number): void => {
    dwell -= step;
    if (!queue.length || (dwell > 0 && !env.calm)) return;
    told = queue.shift()!;
    const line = told();
    dwell = DWELL;
    if (line === status.textContent) return;
    status.textContent = line;
    settle(status);
  };
  const splash = (i: number, force: number): void => {
    const machine = machines[i];
    if (!machine) return;
    rings.set([machine.r, machine.d, 0, force], nextRing * 4);
    nextRing = (nextRing + 1) % RINGS;
    lines[i]!.bobSpeed -= force * 0.5;
  };

  const start = (count: number): void => {
    model = new Fleet(count, words, say, splash);
    if (env.calm) model.pose();
    racks.forEach((rack, i) => {
      rack.hidden = i >= count;
      rack.setAttribute("aria-pressed", "true");
    });
  };

  const press = (act: () => void): void => {
    model.still = env.calm;
    // The answer to a press does not wait its turn.
    queue.length = 0;
    dwell = 0;
    act();
    if (env.calm) model.finish();
    racks.forEach((rack, i) =>
      rack.setAttribute("aria-pressed", String(model.racks[i]?.net ?? true)),
    );
    env.redraw();
  };
  racks.forEach((rack, i) => {
    rack.addEventListener("click", () =>
      press(() => {
        const line = lines[i]!;
        line.hum = 1;
        splash(i, 0.9);
        model.toggle(i);
        if (model.racks[i]!.net) line.speed -= 3;
      }),
    );
    rack.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse") return;
      over = i;
      lines[i]!.hum = Math.max(lines[i]!.hum, 0.45);
    });
    rack.addEventListener("pointerleave", () => (over = -1));
  });
  root
    .querySelector("[data-deploy]")!
    .addEventListener("click", () => press(() => model.deploy(true)));

  /** Cuts every machine and the mast into walls, far ones first. */
  const build = (): void => {
    const cell = clamp(width / 92, 4.6, 7.4);
    const out: number[] = [];
    const box = (id: number, w: number, p: number, h: number): void => {
      const [across, into, up] = [VIEW.ca, VIEW.sa, VIEW.cp].map(
        (k) => (k * view.s) / (k === VIEW.cp ? cell / 0.6 : cell),
      ) as [number, number, number];
      const count = (n: number): number => Math.max(1, Math.round(n));
      out.push(id, 0, w, h, -w / 2, 0, -p / 2, 0, count(w * across), count(h * up));
      out.push(id, 1, p, h, w / 2, 0, -p / 2, 0, count(p * into), count(h * up));
      out.push(
        id,
        2,
        w,
        p,
        -w / 2,
        h,
        -p / 2,
        0,
        count(w * across),
        count((p * VIEW.ca * VIEW.sp * view.s * 0.6) / cell),
      );
    };
    const order = machines.map((_, i) => i).sort((a, b) => machines[b]!.d - machines[a]!.d);
    let mast = false;
    for (const i of order) {
      const { w, p, h, d } = machines[i]!;
      if (d < 0 && !mast) {
        box(MAST_ID, 0.42, 0.42, 0.16);
        box(MAST_ID, 0.07, 0.07, MAST);
        mast = true;
      }
      box(i, w, p, h);
    }
    faces = out.length / WALL;
    gl.bindVertexArray(wall.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, wall.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, flat.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, 4, gl.STATIC_DRAW);
    water.use();
    gl.uniform2f(water.at("cell"), cell * 1.05, (cell * 1.05) / 0.6);
  };

  const theme = (): void => {
    const { ground, light, ink, mid, hot, fg } = inks(root);
    walls.use();
    const set = (name: string, colour: Colour): void => gl.uniform3fv(walls.at(name), colour);
    set("ground", ground);
    set("paper", env.dark ? blend(ground, mid, 0.85) : light);
    set("shade", env.dark ? blend(ground, mid, 0.12) : blend(ground, mid, 0.5));
    set("ink", ink);
    set("deep", env.dark ? blend(ground, [0, 0, 0], 0.45) : blend(ink, fg, 0.25));
    set("hot", hot);
    gl.uniform1f(walls.at("dark"), env.dark ? 1 : 0);
    water.use();
    gl.uniform3fv(water.at("ink"), env.dark ? blend(ink, mid, 0.5) : blend(ink, mid, 0.6));
    threads.colours(ink, hot);
  };

  const simulate = (step: number): void => {
    model.still = env.calm;
    if (!env.calm) model.step(step);
    tell(step);
    busy = false;
    for (let i = 0; i < machines.length; i++) {
      const rack = model.racks[i]!;
      const line = lines[i]!;
      const target = rack.net ? 0.07 : 1.25;
      if (env.calm) {
        line.sag = target;
        line.hum = line.bob = 0;
        line.dim = rack.net ? 0 : 1;
      } else {
        // Falls slowly, snaps back tight.
        const pull = rack.net ? 190 : 26;
        const drag = rack.net ? 13 : 5.5;
        line.speed += ((target - line.sag) * pull - line.speed * drag) * step;
        line.sag += line.speed * step;
        line.bobSpeed += (-line.bob * 70 - line.bobSpeed * 7) * step;
        line.bob += line.bobSpeed * step;
        line.hum *= Math.exp(-3.2 * step);
        line.dim = damp(line.dim, rack.net || rack.doing !== "idle" ? 0 : 1, 3, step);
      }
      line.warm = damp(line.warm, over === i ? 1 : 0, 12, step || 1);
      busy ||=
        rack.order > 0 ||
        rack.doing === "rising" ||
        rack.doing === "draining" ||
        Math.abs(line.speed) + Math.abs(line.bobSpeed) + line.hum > 0.02 ||
        Math.abs(line.warm - (over === i ? 1 : 0)) > 0.01;
      const tag = rack.doing === "lost" ? String(Math.max(1, Math.ceil(rack.wait))) : "";
      if (tag !== shownTag[i]) {
        shownTag[i] = tag;
        tags[i]!.textContent = tag;
      }
    }
    for (let i = 0; i < RINGS; i++) {
      rings[i * 4 + 2]! += step;
      rings[i * 4 + 3]! *= Math.exp(-1.5 * step);
      if (env.calm) rings[i * 4 + 3] = 0;
    }
  };

  /** The lines, one character after the other, and the order on its way down. */
  const rope = (i: number, time: number, tight: number): void => {
    const machine = machines[i]!;
    const line = lines[i]!;
    const rack = model.racks[i]!;
    const { ox, oy, s } = view;
    const top = mix(-0.1, MAST, tight);
    const end = at[i * 4 + 1]! + machine.h;
    const r1 = machine.r;
    const d1 = machine.d + machine.p * 0.18;
    const size = clamp(s * 0.125, 7.5, 13);
    const gap = size * 0.66;
    const run =
      Math.hypot(r1 * s, ((top - end) * VIEW.cp - d1 * VIEW.sp) * s) + Math.abs(line.sag) * s * 1.3;
    const count = Math.max(4, Math.round(run / gap));
    // A slack line that would hang straight down swings out to the side.
    const aside = Math.max(0, line.sag - 0.1) * 0.34 * (r1 < 0 ? -1 : 1);
    const hum = line.hum * 0.05 * Math.sin(time * 46);
    const head = rack.order > 0 ? rack.order / 0.7 : -1;
    let x0 = ox;
    let y0 = oy - Math.max(0.015, top) * VIEW.cp * s;
    for (let j = 1; j <= count; j++) {
      const k = j / count;
      const belly = 4 * k * (1 - k);
      const y = Math.max(
        0.015,
        mix(top, end, k) - belly * line.sag + hum * Math.sin(k * Math.PI * 3),
      );
      const x1 = ox + (r1 * k + belly * aside) * s;
      const y1 = oy - (y * VIEW.cp + d1 * k * VIEW.sp) * s;
      const near = head < 0 ? 0 : Math.exp(-(((k - head) * run) ** 2) / 260);
      threads.add(
        (x0 + x1) / 2,
        (y0 + y1) / 2,
        Math.atan2(y1 - y0, x1 - x0),
        size * (1 + near * 0.55),
        near > 0.45 ? PULSE_GLYPH : ROPE_GLYPH,
        tight * tight * mix(env.dark ? 0.75 : 0.85, 0.36, line.dim) + near * 0.4,
        near,
      );
      x0 = x1;
      y0 = y1;
    }
  };

  /** They come up out of the water, the mast first, then the far machines before the near. */
  const risen = (from: number, shown: number): number => {
    const t = smoothstep(from, from + 0.5, shown);
    return 1 - (1 - t) * (1 - t);
  };

  const draw = (time: number, shown: number): void => {
    for (let i = 0; i < machines.length; i++) {
      const machine = machines[i]!;
      const rack = model.racks[i]!;
      const line = lines[i]!;
      const up = risen(0.12 + (0.3 * (2.4 - machine.d)) / 4.8, shown);
      const k = i * 4;
      at[k + 1] = (up - 1) * (machine.h + 0.1) + line.bob * 0.35 + line.warm * 0.05;
      at[k + 3] = up;
      load[k] = rack.level;
      load[k + 1] = clamp(rack.heat);
      load[k + 2] = line.dim;
      load[k + 3] = line.warm;
      sign[k] = rack.runs;
      sign[k + 1] = rack.takes;
    }
    at[MAST_ID * 4 + 1] = (risen(0, shown) - 1) * MAST;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    walls.use();
    gl.uniform4fv(walls.at("at"), at);
    gl.uniform4fv(walls.at("load"), load);
    gl.uniform4fv(walls.at("sign"), sign);
    gl.uniform1f(walls.at("time"), env.calm ? 0 : time % 1000);
    gl.uniform1f(walls.at("mirror"), -1);
    gl.bindVertexArray(wall.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, faces);

    water.use();
    gl.uniform4fv(water.at("at"), at);
    gl.uniform4fv(water.at("ring"), rings);
    gl.uniform1f(water.at("time"), env.calm ? 0 : time % 1000);
    gl.uniform1f(water.at("calm"), smoothstep(0.05, 0.6, shown));
    gl.bindVertexArray(flat.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1);

    walls.use();
    gl.uniform1f(walls.at("mirror"), 1);
    gl.bindVertexArray(wall.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, faces);

    const tight = smoothstep(0.62, 0.98, shown);
    if (tight > 0) for (let i = 0; i < machines.length; i++) rope(i, time, tight);
    threads.draw();
  };

  theme();
  return {
    theme,
    retell() {
      Object.assign(words, JSON.parse(root.dataset.words!));
      if (!told) return;
      status.textContent = told();
      if (spoken.textContent) speak(told());
    },
    resize(w, h, dpr) {
      width = w;
      const ratio = Math.min(dpr, w < 480 ? 3 : 2);
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      machines = place(w, h);
      const count = machines.length;
      view = frame(machines, w, h);
      if (model?.racks.length !== count) start(count);
      at.fill(0);
      machines.forEach((machine, i) => {
        at.set([machine.r, 0, machine.d, 1], i * 4);
        halves.set([machine.w / 2, machine.p / 2], i * 2);
        sign[i * 4 + 3] = machine.h;
        const { ox, oy, s } = view;
        const half = ((machine.w * VIEW.ca + machine.p * VIEW.sa) / 2) * s;
        const deep = ((machine.w * VIEW.sa + machine.p * VIEW.ca) / 2) * VIEW.sp * s;
        const middle = oy - machine.d * VIEW.sp * s;
        const top = middle - deep - machine.h * VIEW.cp * s;
        const style = racks[i]!.style;
        style.left = `${ox + machine.r * s - half}px`;
        style.top = `${top}px`;
        style.width = `${half * 2}px`;
        style.height = `${middle + deep - top}px`;
        style.zIndex = String(10 - Math.round(machine.d * 3));
      });
      at.set([0, 0, 0, 0.35], MAST_ID * 4);
      halves.set([0.21, 0.21], MAST_ID * 2);
      sign[MAST_ID * 4 + 3] = MAST;
      build();
      for (const shader of [walls, water]) {
        shader.use();
        gl.uniform2f(shader.at("size"), w, h);
        gl.uniform4f(shader.at("view"), view.ox, view.oy, view.s, 0);
        gl.uniform2fv(shader.at("half_"), halves);
      }
      threads.resize(w, h);
      // A new size empties the canvas. The very first draw makes the browser finish the shaders,
      // which is better done out of sight than on arrival.
      draw(moment, seen);
      if (!arrived) gl.clear(gl.COLOR_BUFFER_BIT);
    },
    frame(time, step, shown) {
      arrived = true;
      moment = time;
      seen = shown;
      simulate(step);
      if (due(time, step, busy || shown < 1)) draw(time, shown);
    },
  };
}
