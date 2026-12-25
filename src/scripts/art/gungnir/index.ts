/**
 * A fish ladder: eight pools, one per language, as deep as what it scores, each spilling into
 * the next one down. They fill once, from rust to the last. With a model the pools take its
 * scores and sort themselves again. Pointing at a name shows a model, pressing it stays there.
 */
import { INDEX_TOP, MODELS, OVERALL, ranked } from "../../../data/gungnir";
import { clamp, damp, smoothstep } from "../../clock";
import { monoReady, rgb, token } from "../ink";
import { letters } from "../letters";
import { link, webgl } from "../link";
import { pace } from "../pace";
import { CHARS, DROPS, LANES, POOL } from "./shader";
import type { MountArt } from "../art";

/** Seconds a pool takes to fill, and until the next one starts. */
const FILL = 1.1;
const NEXT = 0.14;

interface Pool {
  element: HTMLElement;
  number: HTMLElement;
  /** Its score and its place from the left, on their way to those of the choice. */
  score: number;
  place: number;
  /** What the number says. */
  said: number;
}

export const mount: MountArt = async (root, env) => {
  const field = root.querySelector<HTMLElement>("[data-pools]")!;
  const canvas = field.querySelector("canvas")!;
  const names = [...root.querySelectorAll<HTMLButtonElement>("[data-model]")];
  const family = await monoReady();
  const gl = webgl(canvas, { alpha: true, antialias: false, depth: false });
  if (!gl) throw new Error("no webgl2");
  const [water] = await link(gl, [POOL]);
  if (!water) throw new Error("no shader");
  const texture = gl.createTexture()!;
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.bindVertexArray(gl.createVertexArray());
  water.use();

  const pools = [...field.querySelectorAll<HTMLElement>("[data-pool]")].map((element, i): Pool => ({
    element,
    number: element.querySelector<HTMLElement>("[data-number]")!,
    score: OVERALL[i]!,
    place: i,
    said: -1,
  }));
  let scores: readonly number[] = OVERALL;
  let order = ranked(scores);
  let picked = -1;
  let pointed = -1;
  let [width, height] = [1, 1];
  let [cell, line, gap] = [10, 11, 10];
  let since = 0;
  let started = env.calm;
  let moving = true;
  const worth = pace();

  const sight = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      sight.disconnect();
      started = true;
    },
    { threshold: 0.35 },
  );
  sight.observe(field);
  env.signal.addEventListener("abort", () => sight.disconnect(), { once: true });

  const show = (): void => {
    const model = pointed >= 0 ? pointed : picked;
    scores = MODELS[model]?.scores ?? OVERALL;
    order = ranked(scores);
    names.forEach((name, i) => {
      name.toggleAttribute("data-lit", i === model + 1);
      name.setAttribute("aria-pressed", String(i === picked + 1));
    });
    moving = true;
    env.redraw();
  };
  names.forEach((name, i) => {
    name.addEventListener("click", () => {
      picked = picked === i - 1 ? -1 : i - 1;
      pointed = -1;
      show();
    });
    for (const type of ["pointerenter", "pointerleave"] as const)
      name.addEventListener(type, (event) => {
        if (event.pointerType !== "mouse") return;
        pointed = type === "pointerenter" ? i - 1 : -1;
        show();
      });
  });

  const inks = (): void => {
    gl.uniform3fv(water.at("uPale"), rgb(token("--water-2")));
    gl.uniform3fv(water.at("uDeep"), rgb(token("--water")));
    gl.uniform3fv(water.at("uOwn"), rgb(token("--salmon")));
  };

  /** Moves the pools towards the choice; says whether any is still on its way. */
  const settle = (step: number): boolean => {
    let still = true;
    const to = (value: number, target: number, rate: number, near: number): number => {
      const next = env.calm ? target : damp(value, target, rate, step);
      if (Math.abs(next - target) < near) return target;
      still = false;
      return next;
    };
    pools.forEach((pool, i) => {
      pool.score = to(pool.score, scores[i]!, 6, 0.05);
      pool.place = to(pool.place, order.indexOf(i), 6, 0.002);
    });
    return !still;
  };

  /** How full the pool at a place is. */
  const filled = (place: number): number =>
    env.calm ? 1 : 1 - (1 - clamp((since - place * NEXT) / FILL)) ** 3;

  return {
    resize(_width, _height, dpr) {
      [width, height] = [canvas.clientWidth, canvas.clientHeight];
      const wide = width > 640;
      [cell, line, gap] = wide ? [9.6, 11, 12] : [6.6, 8.4, 5];
      const sharp = Math.min(dpr, 2);
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(height * sharp);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(water.at("uView"), width, height);
      gl.uniform2f(water.at("uCell"), cell, line);
      gl.uniform1f(water.at("uSprite"), letters(gl, texture, CHARS, wide ? 14 : 10, family, sharp));
      inks();
      moving = true;
    },
    theme: inks,
    frame(time, step) {
      const filling = started && since < NEXT * pools.length + FILL;
      if (!worth(time, step, moving || filling)) return;
      const passed = Math.min(0.1, step);
      if (started) since += passed;
      const wasMoving = moving;
      if (moving) moving = settle(passed);

      const across = width / pools.length;
      const top = ({ score, place }: Pool): number =>
        height - (score / INDEX_TOP) * height * filled(place);
      if (wasMoving || filling || !since)
        for (const pool of pools) {
          const full = filled(pool.place);
          const said = Math.round(pool.score * full);
          const { style } = pool.element;
          style.setProperty("--place", pool.place.toFixed(4));
          style.setProperty("--level", ((pool.score / INDEX_TOP) * full).toFixed(4));
          pool.number.style.opacity = smoothstep(0, 0.4, full).toFixed(2);
          if (said !== pool.said) pool.number.textContent = String((pool.said = said));
        }

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(water.at("uTime"), time % 7200);
      const columns = Math.ceil((across - gap) / cell) + 2;
      gl.uniform1i(water.at("uColumns"), columns);
      pools.forEach((pool, i) => {
        const surface = top(pool);
        const rows = Math.ceil((height - surface) / line);
        if (rows < 1) return;
        const next = pools[order[order.indexOf(i) + 1] ?? -1];
        // Water falls between two pools that are where they belong.
        const apart = next ? Math.abs(next.place - pool.place - 1) : 1;
        const falls = next
          ? (1 - smoothstep(0, 0.12, apart)) * smoothstep(5, 14, top(next) - surface)
          : 0;
        gl.uniform1i(water.at("uRows"), rows);
        gl.uniform1f(water.at("uSeed"), i + 1);
        gl.uniform4f(
          water.at("uPool"),
          pool.place * across + gap / 2,
          surface,
          across - gap,
          i ? 0 : 1,
        );
        gl.uniform3f(
          water.at("uNext"),
          (next?.place ?? 0) * across + gap / 2,
          next ? top(next) : surface,
          falls,
        );
        gl.drawArraysInstanced(
          gl.TRIANGLE_STRIP,
          0,
          4,
          columns * rows + (falls ? LANES * DROPS : 0),
        );
      });
    },
  };
};
