/**
 * Nine currents, one per model, falling through the eight languages from rust to the last.
 * The marks and numbers are in the page; this draws the lines between them, once, from left
 * to right. Pointing at a line or pressing a model's name lights its profile and shows its
 * numbers instead of the average.
 */
import { INDEX_SCALE, MODELS, OVERALL } from "../../../data/gungnir";
import { clamp, damp, mix, smoothstep } from "../../clock";
import { monoReady } from "../ink";
import { Pen } from "./pen";
import type { MountArt } from "../art";

const LAST = OVERALL.length - 1;
const DASH = 0;
const WAVE = 1;

export const mount: MountArt = async (root, env) => {
  const plot = root.querySelector<HTMLElement>("[data-plot]")!;
  const marks = [...root.querySelectorAll<HTMLElement>("[data-mark]")];
  const numbers = [...root.querySelectorAll<HTMLElement>("[data-number]")];
  const names = [...root.querySelectorAll<HTMLButtonElement>("[data-model]")];
  const pen = new Pen(root.querySelector("canvas")!, await monoReady(), "-~", [
    "--water-2",
    "--water",
  ]);
  const spread = Number(plot.dataset.spread);
  const light = MODELS.map(() => 0);
  let dim = 0;
  let drawn = 0;
  let started = env.calm;
  let picked = -1;
  let pointed = -1;
  let dirty = true;

  new IntersectionObserver(
    (entries, observer) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      started = true;
    },
    { threshold: 0.4 },
  ).observe(plot);

  const across = (model: number, column: number): number =>
    ((column + 0.5 + ((model - (MODELS.length - 1) / 2) / MODELS.length) * spread) / (LAST + 1)) *
    pen.width;
  const up = (score: number): number =>
    (1 - (score - INDEX_SCALE[0]) / (INDEX_SCALE[1] - INDEX_SCALE[0])) * pen.height;
  /** Height of a model's line at a distance across: level at every mark, a slope between two. */
  const heightAt = (model: number, x: number): number => {
    const { scores } = MODELS[model]!;
    const first = across(model, 0);
    const at = clamp(((x - first) / pen.width) * (LAST + 1), 0, LAST);
    const i = Math.min(Math.floor(at), LAST - 1);
    return up(mix(scores[i]!, scores[i + 1]!, smoothstep(0.08, 0.92, at - i)));
  };

  const active = (): number => (pointed >= 0 ? pointed : picked);
  const show = (): void => {
    const model = active();
    const scores = MODELS[model]?.scores ?? OVERALL;
    numbers.forEach((number, i) => (number.textContent = String(Math.round(scores[i]!))));
    names.forEach((name, i) => {
      name.toggleAttribute("data-lit", i === model + 1);
      name.setAttribute("aria-pressed", String(i === picked + 1));
    });
    plot.toggleAttribute("data-picked", model >= 0);
    marks.forEach((mark) => mark.toggleAttribute("data-lit", Number(mark.dataset.mark) === model));
    dirty = true;
    env.redraw();
  };

  names.forEach((name, i) => {
    name.addEventListener("click", () => {
      picked = picked === i - 1 ? -1 : i - 1;
      pointed = -1;
      show();
    });
    name.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse") return;
      pointed = i - 1;
      show();
    });
    name.addEventListener("pointerleave", (event) => {
      if (event.pointerType !== "mouse") return;
      pointed = -1;
      show();
    });
  });

  const nearest = (event: PointerEvent): number => {
    const box = plot.getBoundingClientRect();
    const [x, y] = [event.clientX - box.left, event.clientY - box.top];
    let best = -1;
    let distance = 26;
    for (let model = 0; model < MODELS.length; model++) {
      const away = Math.abs(heightAt(model, x) - y);
      if (away < distance) [best, distance] = [model, away];
    }
    return best;
  };
  plot.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    const model = nearest(event);
    if (model !== pointed) {
      pointed = model;
      show();
    }
  });
  plot.addEventListener("pointerleave", () => {
    if (pointed < 0) return;
    pointed = -1;
    show();
  });
  plot.addEventListener("click", (event) => {
    const model = nearest(event as PointerEvent);
    picked = model === picked ? -1 : model;
    show();
  });

  return {
    resize(width, _height, dpr) {
      pen.resize(plot.clientWidth, plot.clientHeight, dpr, width > 700 ? 12 : 9.5);
      dirty = true;
    },
    theme() {
      pen.colours();
      dirty = true;
    },
    frame(_time, dt) {
      if (env.calm) drawn = 1;
      else if (started && drawn < 1) {
        drawn = Math.min(1, drawn + dt / 1.9);
        dirty = true;
      }
      const model = active();
      let moving = false;
      const towards = (value: number, target: number): number => {
        if (value === target) return value;
        moving = true;
        const next = env.calm ? target : damp(value, target, 12, dt);
        return Math.abs(next - target) < 0.01 ? target : next;
      };
      dim = towards(dim, model >= 0 ? 1 : 0);
      for (let i = 0; i < light.length; i++) light[i] = towards(light[i]!, i === model ? 1 : 0);
      if (!dirty && !moving) return;
      dirty = false;

      const front = smoothstep(0, 1, drawn) * (pen.width + 160);
      marks.forEach((mark) =>
        mark.toggleAttribute("data-in", Number(mark.dataset.x) * pen.width < front - 40),
      );
      pen.clear();
      const pace = pen.width > 700 ? 8.4 : 6.2;
      for (let i = 0; i < MODELS.length; i++) {
        const lit = light[i]!;
        const end = across(i, LAST);
        let x = across(i, 0);
        let count = i * 3;
        while (x < end && x < front) {
          const y = heightAt(i, x);
          const slope = (heightAt(i, x + 1) - heightAt(i, x - 1)) / 2;
          const angle = Math.atan(slope);
          const wave = Math.abs(angle) < 0.42 ? WAVE : DASH;
          const near = clamp((front - x) / 140);
          const alpha = near * mix(0.95, 0.4, dim);
          pen.put(wave, x, y, angle, 0, alpha * (1 - lit));
          pen.put(wave, x, y, angle, 1, near * lit);
          x += pace * Math.cos(angle);
          count++;
        }
      }
    },
  };
};
