/**
 * A river comes in from the edge of the page and parts into a delta. Every implementation is an
 * arm, as wide as what it hashes in a second, and the water runs equally fast in all of them.
 * With another cpu the arms swell, dry up and change places. The water comes in once, and
 * hurries when the page scrolls on faster than it runs.
 */
import { formatNumber } from "../../../data/format";
import { manner, ranked, STREAMS } from "../../../data/lsh";
import { clamp, damp, smoothstep } from "../../clock";
import type { MountArt } from "../art";
import { monoReady, rgb, token } from "../ink";
import { letters } from "../letters";
import { link, webgl } from "../link";
import { pace } from "../pace";
import { CHARS, STREAM } from "./shader";

/** Pixels a second. */
const SPEED = 62;
/** Seconds until the water is at the end of the widest arm, and how much longer a narrow one takes. */
const ARRIVE = 1.2;
const NARROWER = 0.35;
/** How many times as fast the water runs at most when it hurries. */
const HURRY = 3.2;
/** Room for the large number, where it stands above its arm. */
const LARGE = 32;
/** Where the arms part, as shares of the way, beside their names and under them. */
const PART = [0.1, 0.74] as const;
const PART_NARROW = [0.02, 0.46] as const;

interface Row {
  element: HTMLElement;
  manner: HTMLElement;
  number: HTMLElement;
  /** Flow, middle in the river, middle of the arm and presence, on their way to the choice. */
  flow: number;
  from: number;
  y: number;
  here: number;
  /** What the number says. */
  said: string;
}

export const mount: MountArt = async (root, env) => {
  const field = root.querySelector<HTMLElement>(".lsh__water")!;
  const list = field.querySelector("ol")!;
  const canvas = field.querySelector("canvas")!;
  const cpus = [...root.querySelectorAll<HTMLButtonElement>("[data-cpu]")];
  const family = await monoReady();
  const gl = webgl(canvas, { alpha: true, antialias: false, depth: false });
  if (!gl) throw new Error("no webgl2");
  const [stream] = await link(gl, [STREAM]);
  if (!stream) throw new Error("no shader");
  const texture = gl.createTexture()!;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindVertexArray(gl.createVertexArray());
  stream.use();

  const rows = STREAMS.map((_, i): Row => {
    const element = list.querySelector<HTMLElement>(`[data-stream="${i}"]`)!;
    return {
      element,
      manner: element.querySelector<HTMLElement>("[data-manner]")!,
      number: element.querySelector<HTMLElement>("[data-flow]")!,
      flow: 0,
      from: 0,
      y: 0,
      here: 0,
      said: "",
    };
  });
  let cpu = 0;
  let order = ranked(cpu);
  /** Pixels per gigabyte a second, room for a name above an arm, and the size of the field. */
  let scale = 30;
  let above = 0;
  let [width, height] = [1, 1];
  let [cell, gap] = [9, 8];
  let run = 0;
  let since = 0;
  let haste = 1;
  let started = env.calm;
  /** Top of the field on the page. */
  let top = 0;
  let placed = false;
  const worth = pace();

  const sight = new IntersectionObserver(
    (entries) => {
      const seen = entries.find((entry) => entry.isIntersecting);
      if (!seen) return;
      sight.disconnect();
      top = scrollY + seen.boundingClientRect.top;
      started = true;
    },
    { threshold: 0.25 },
  );
  sight.observe(field);
  env.signal.addEventListener("abort", () => sight.disconnect(), { once: true });

  const flowOf = (i: number): number => STREAMS[i]!.flow[cpu]![0];
  /** Seconds until the water is at the end of an arm. */
  const arrival = (flow: number): number =>
    ARRIVE * (flowOf(order[0]!) / Math.max(flow, 0.1)) ** NARROWER;
  const choose = (next: number): void => {
    cpu = next;
    order = ranked(cpu);
    cpus.forEach((name, i) => name.setAttribute("aria-pressed", String(i === cpu)));
    rows.forEach(({ element, manner: how }, i) => {
      element.hidden = !flowOf(i);
      how.textContent = manner(STREAMS[i]!, cpu)?.[env.lang] ?? "";
    });
    list.append(...order.map((i) => rows[i]!.element)); // read out in the order it is seen
    env.redraw();
  };
  cpus.forEach((name, i) => name.addEventListener("click", () => choose(i)));

  const inks = (): void => {
    gl.uniform3fv(stream.at("uPale"), rgb(token("--water-2")));
    gl.uniform3fv(stream.at("uDeep"), rgb(token("--water")));
    gl.uniform3fv(stream.at("uOwn"), rgb(token("--salmon")));
  };

  /** Moves everything towards the choice; the room that is left is shared between the streams. */
  const settle = (step: number): void => {
    const now = env.calm || !placed;
    const to = (value: number, target: number, rate: number): number =>
      now ? target : damp(value, target, rate, step);
    const water = order.reduce((sum, i) => sum + flowOf(i) * scale, 0);
    const large = above && LARGE;
    const room = (height - water - large) / order.length - above;
    let y = room / 2;
    let from = (height - water) / 2;
    const middles = new Map<number, [from: number, to: number]>();
    for (const i of order) {
      const tall = flowOf(i) * scale;
      if (STREAMS[i]!.own === "many") y += large;
      middles.set(i, [from + tall / 2, y + above + tall / 2]);
      y += above + tall + room;
      from += tall;
    }
    rows.forEach((row, i) => {
      const middle = middles.get(i);
      const rate = 7 - order.indexOf(i) * 0.25;
      if (middle) {
        const fresh = row.here < 0.02;
        row.from = fresh ? middle[0] : to(row.from, middle[0], rate);
        row.y = fresh ? middle[1] : to(row.y, middle[1], rate);
      }
      row.here = to(row.here, middle ? 1 : 0, 9);
      row.flow = to(row.flow, flowOf(i), rate);
      const { element, number } = row;
      const top = above ? row.y - (row.flow * scale) / 2 : row.y;
      element.style.translate = `0 ${top.toFixed(1)}px`;
      const said = formatNumber(
        Math.abs(row.flow - flowOf(i)) < 0.004 ? flowOf(i) : row.flow,
        env.lang,
        2,
      );
      if (said !== row.said) number.textContent = row.said = said;
    });
    placed = true;
  };

  /**
   * How much faster than by itself the water comes in: it is due at the end of the arms when
   * the field is in the middle of the window, and hurries as much as it is behind.
   */
  const hurry = (): number => {
    const all = arrival(flowOf(order.at(-1)!));
    if (!started || since >= all) return 1;
    const come = clamp((scrollY + innerHeight - top) / ((innerHeight + height) / 2));
    return clamp(1 + (come * all - since) * 4, 1, HURRY);
  };

  return {
    resize(_width, _height, dpr) {
      [width, height] = [canvas.clientWidth, canvas.clientHeight];
      const style = getComputedStyle(field);
      scale = parseFloat(style.getPropertyValue("--gb"));
      above = parseFloat(style.getPropertyValue("--above"));
      const font = above ? 12 : 14.5;
      [cell, gap] = above ? [8.2, 8.2] : [10, 10];
      const sharp = Math.min(dpr, 2);
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(height * sharp);
      gl.viewport(0, 0, canvas.width, canvas.height);
      const sprite = letters(gl, texture, CHARS, font, family, sharp);
      gl.uniform2f(stream.at("uView"), width, height);
      gl.uniform2f(stream.at("uCell"), cell, gap);
      gl.uniform1f(stream.at("uSprite"), sprite);
      gl.uniform1f(stream.at("uBend"), above ? 2.6 : 4.4);
      inks();
      placed = false;
    },
    theme: inks,
    frame(time, step) {
      if (!worth(time, step, haste > 1.05)) return;
      const passed = Math.min(0.1, step);
      haste = damp(haste, hurry(), 9, passed);
      run = (run + passed * SPEED * haste) % (cell * 4096);
      if (started) since += passed * haste;
      settle(passed);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(stream.at("uRun"), run / cell);
      const columns = Math.ceil(width / cell) + 2;
      gl.uniform1i(stream.at("uColumns"), columns);
      const part = above ? PART_NARROW : PART;
      rows.forEach((row, i) => {
        if (row.here < 0.02) return;
        const thick = row.flow * scale;
        const front = env.calm ? 1 : Math.min(1, since / arrival(row.flow)) ** 0.8;
        row.element.style.opacity = (row.here * smoothstep(0.7, 1, front)).toFixed(2);
        if (!front) return;
        const reach = Math.ceil(thick / 2 / gap + 0.5);
        gl.uniform4f(stream.at("uArm"), thick, i * 2.4, row.here, STREAMS[i]!.own ? 1 : 0);
        gl.uniform4f(stream.at("uWay"), row.from, row.y, part[0] * width, part[1] * width);
        gl.uniform1f(stream.at("uFront"), (width + 110) * front);
        gl.uniform1i(stream.at("uReach"), reach);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, columns * (reach * 2 + 1));
      });
    },
  };
};
