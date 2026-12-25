import { angleOf, ring } from "../../../data/phoebe";
import type { Ring } from "../../../data/phoebe";
import { fill } from "../../../data/phoebe-words";
import type { PhoebeWords } from "../../../data/phoebe-words";
import { clamp, damp, mix, smoothstep } from "../../clock";
import type { Art, ArtEnv } from "../art";
import {
  blend,
  context,
  inks,
  program,
  settle,
  sheet,
  speaker,
  square,
  Threads,
} from "../coeus/gl";
import type { Colour } from "../coeus/gl";
import { monoReady } from "../ink";
import { land } from "./land";
import { Nodes } from "./nodes";
import type { Saying, Values } from "./nodes";
import { MOON_FRAGMENT, MOON_VERTEX } from "./shaders";

/** What travels between the nodes, as it reads on the wire. */
const codes = (text: string): number[] => [...text].map((character) => character.charCodeAt(0));
const WIRE = codes("up 1 cpu 0.42 load 1.07 disk 0.61 mem 0.38 ");

export async function mount(root: HTMLElement, env: ArtEnv): Promise<Art> {
  const family = await monoReady();
  const canvas = root.querySelector("canvas")!;
  const buttons = [...root.querySelectorAll<HTMLButtonElement>("[data-node]")];
  const names = buttons.map((button) => button.querySelector<HTMLElement>("i")!);
  const gl = context(canvas);
  const ramp = sheet(gl, family);
  const quad = square(gl);
  const moon = program(gl, MOON_VERTEX, MOON_FRAGMENT);
  const threads = new Threads(gl, quad, 900, ramp);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const map = land();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    map.width,
    map.height,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    map.pixels,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  moon.use();
  gl.uniform1fv(moon.at("ramp"), ramp);
  gl.uniform1i(moon.at("land"), 1);

  const note = root.querySelector<HTMLElement>("[data-note]")!;
  const [first, then] = [...note.children] as [HTMLElement, HTMLElement];
  const speak = speaker(root.querySelector("[role=status]")!);
  const words = JSON.parse(root.dataset.words!) as PhoebeWords;
  const say = (key: Saying, values: Values, aloud: boolean): void => {
    const counted = { ...values, up: words.count[values.up]!, all: words.count[values.all]! };
    const [a, b] = words[key].map((text) => fill(text, counted)) as [string, string];
    if (first.textContent !== a) {
      first.textContent = a;
      then.textContent = b;
      note.toggleAttribute("data-alert", key === "down" || key === "alone");
      settle(note);
    }
    if (aloud) speak(`${a} ${b}`);
  };

  let model!: Nodes;
  let place!: Ring;
  let over = -1;
  let hushed = false;
  let paged = WIRE;
  const most = buttons.length;
  const at = new Float32Array(most * 4);
  const now = new Float32Array(most * 4);
  /** Shift along the ring towards a gap, size, and warmth under the pointer, per moon. */
  const shift = new Float32Array(most);
  const size = new Float32Array(most).fill(1);
  const warm = new Float32Array(most);

  buttons.forEach((button, i) => {
    button.addEventListener("click", () => {
      model.toggle(i);
      if (env.calm) model.finish();
      button.setAttribute("aria-pressed", String(model.nodes[i]!.up));
      env.redraw();
    });
    button.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse") over = i;
    });
    button.addEventListener("pointerleave", () => (over = -1));
  });

  const theme = (): void => {
    const { ground, light, ink, mid, hot, fg } = inks(root);
    moon.use();
    const set = (name: string, colour: Colour): void => gl.uniform3fv(moon.at(name), colour);
    set("ground", ground);
    set("paper", env.dark ? blend(mid, ink, 0.32) : light);
    set("shade", env.dark ? blend(ground, mid, 0.1) : blend(ground, mid, 0.62));
    set("ink", env.dark ? blend(ink, fg, 0.55) : ink);
    set("deep", blend(ink, fg, 0.5));
    gl.uniform1f(moon.at("dark"), env.dark ? 1 : 0);
    threads.colours(ink, hot);
  };

  const simulate = (step: number): void => {
    if (!env.calm) model.step(step);
    const { nodes } = model;
    const all = nodes.length;
    nodes.forEach((node, i) => {
      // Those still up lean into the gap a dark neighbour leaves.
      let lean = 0;
      if (node.up)
        nodes.forEach((other, j) => {
          if (other.up || i === j) return;
          let way = ((j - i + all) % all) / all;
          if (way > 0.5) way -= 1;
          if (way !== 0.5) lean += Math.sign(way) * (0.5 - Math.abs(way)) * 0.44;
        });
      const rate = env.calm ? 1e3 : 2.2;
      shift[i] = damp(shift[i]!, lean, rate, step || 1);
      size[i] = damp(size[i]!, node.up ? 1 : 0.68, rate, step || 1);
      warm[i] = damp(warm[i]!, over === i ? 1 : 0, 10, step || 1);
    });
  };

  const here = { x: 0, y: 0 };
  const next = { x: 0, y: 0 };
  /**
   * Characters along a bow from one moon to the next. `lit` goes from 0 to 1 as a page passes.
   */
  const string = (
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
    bend: number,
    slide: number,
    alpha: number,
    lit: number,
    text: readonly number[],
  ): void => {
    const [bx, by] = place.row
      ? [(x0 + x1) / 2, (y0 + y1) / 2 + place.size * 1.25 * bend]
      : [mix((x0 + x1) / 2, place.cx, bend), mix((y0 + y1) / 2, place.cy, bend)];
    const spot = (k: number, out: { x: number; y: number }): void => {
      const [a, b, c] = [(1 - k) * (1 - k), 2 * k * (1 - k), k * k];
      out.x = a * x0 + b * bx + c * x1;
      out.y = a * y0 + b * by + c * y1;
    };
    const length = Math.hypot(bx - x0, by - y0) + Math.hypot(x1 - bx, y1 - by);
    const glyph = clamp(place.size * 0.15, 8.5, 12.5);
    const gap = (glyph * 0.68) / length;
    const [from, to] = [(r0 + 5) / length, 1 - (r1 + 5) / length];
    if (to - from < gap * 6) return;
    const base = Math.floor(slide);
    const back = x1 < x0 - 1;
    for (let j = 0, k = from + (slide - base) * gap; k < to; j++, k += gap) {
      // Read from the left whichever way it runs.
      const letter = (back ? base - j : j - base) % text.length;
      const code = text[letter < 0 ? letter + text.length : letter]!;
      if (code === 32 && lit <= 0) continue;
      spot(k, here);
      spot(k + 0.01, next);
      let angle = Math.atan2(next.y - here.y, next.x - here.x);
      if (angle > Math.PI / 2) angle -= Math.PI;
      else if (angle < -Math.PI / 2) angle += Math.PI;
      const ends =
        smoothstep(from - gap, from + gap * 2, k) * smoothstep(to + gap, to - gap * 2, k);
      if (lit > 0) {
        const along = (k - from) / (to - from);
        const near = smoothstep(lit - 0.5, lit, along) * smoothstep(lit + 0.02, lit, along);
        threads.add(
          here.x,
          here.y,
          angle,
          glyph * (1 + near * 0.15),
          code === 32 ? 45 : code,
          near * alpha,
          1,
        );
      } else threads.add(here.x, here.y, angle, glyph, code, alpha * ends, 0);
    }
  };

  theme();
  return {
    theme,
    resize(width, height, dpr) {
      const ratio = Math.min(dpr, width < 480 ? 3 : 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      place = ring(width, height);
      const count = place.moons.length;
      if (model?.nodes.length !== count) {
        model = new Nodes(count, say);
        if (env.calm) model.pose();
        buttons.forEach((button, i) => {
          button.hidden = i >= count;
          button.setAttribute("aria-pressed", String(model.nodes[i]?.up ?? true));
        });
      }
      root.toggleAttribute("data-row", place.row);
      root.style.setProperty("--moon", `${place.size * 2}px`);
      root.style.setProperty("--middle", `${place.cy}px`);
      moon.use();
      gl.uniform2f(moon.at("size"), width, height);
      gl.uniform1f(moon.at("cell"), clamp(place.size / 15.5, 3, 5.4));
      threads.resize(width, height);
    },
    frame(time, step, shown) {
      simulate(step);
      const { nodes } = model;
      const { cx, cy, rx, ry, row, moons } = place;
      const count = nodes.length;
      const open = 1 - (1 - smoothstep(0, 1, shown)) ** 2;
      nodes.forEach((node, i) => {
        const angle = angleOf(i, count) + shift[i]!;
        const drift = env.calm ? 0 : Math.sin(time * 0.5 + i * 1.9) * place.size * 0.028;
        const spread = 0.72 + 0.28 * open;
        const x = row
          ? moons[i]!.x + shift[i]! * place.size * 1.2
          : cx + rx * spread * Math.cos(angle);
        const y = (row ? moons[i]!.y : cy + ry * spread * Math.sin(angle)) + drift;
        // Each one waxes in its turn as the panel settles.
        const wax = smoothstep(0.08 + (i / count) * 0.42, 0.5 + (i / count) * 0.5, shown);
        const k = i * 4;
        at[k] = x;
        at[k + 1] = y;
        at[k + 2] = place.size * size[i]! * (1 + warm[i]! * 0.035);
        at[k + 3] = smoothstep(0, 0.3, shown);
        now[k] =
          wax >= 1
            ? node.shade
            : node.shade > 0 && node.shade < 1.5
              ? Math.max(node.shade, 1)
              : 1 + wax * 0.999;
        now[k + 1] = node.copy;
        now[k + 2] = warm[i]!;
        buttons[i]!.style.transform =
          `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${size[i]!.toFixed(3)})`;
        names[i]!.style.scale = (1 / size[i]!).toFixed(3);
      });

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const strung = smoothstep(0.7, 1, shown) * (env.dark ? 0.75 : 0.7);
      const slide = env.calm ? 0 : time * 1.6;
      const up = nodes.flatMap((node, i) => (node.up ? [i] : []));
      up.forEach((i, n) => {
        if (up.length < 2 || (n === up.length - 1 && (row || up.length === 2))) return;
        const j = up[(n + 1) % up.length]!;
        const skipped = (j - i + count) % count > 1;
        const fresh = Math.min(nodes[i]!.copy, nodes[j]!.copy);
        const [a, b] = [i * 4, j * 4];
        // What a node missed runs in from its neighbours, faster.
        string(
          at[a]!,
          at[a + 1]!,
          at[a + 2]!,
          at[b]!,
          at[b + 1]!,
          at[b + 2]!,
          skipped ? (row ? 0.1 : 0.42) : 0.1,
          slide,
          strung * mix(0.55, 1, fresh),
          0,
          WIRE,
        );
      });
      const { page } = model;
      if (hushed !== Boolean(page)) {
        hushed = Boolean(page);
        note.toggleAttribute("data-hush", hushed);
        if (page) paged = codes(`${fill(words.down[0], { dead: page.dead + 1 })} `);
      }
      if (page && shown > 0.9) {
        const k = page.teller * 4;
        const [x, y] = row ? [cx, cy + place.size + 40] : [cx, cy];
        string(
          at[k]!,
          at[k + 1]!,
          at[k + 2]!,
          x,
          y,
          row ? 0 : place.size * 0.35,
          0.05,
          time * 3,
          1,
          page.at * 1.15,
          paged,
        );
      }
      threads.draw();

      moon.use();
      gl.uniform4fv(moon.at("at"), at);
      gl.uniform4fv(moon.at("now"), now);
      gl.uniform1f(moon.at("time"), env.calm ? 21 : 21 + (time % 5000));
      gl.bindVertexArray(vao);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    },
  };
}
