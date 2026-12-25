/**
 * Nine currents, one per model, falling through the eight languages from rust to the last.
 * The marks and numbers are in the page; this draws the lines between them. Where the
 * languages are columns all nine are drawn, once, from left to right. Where they are rows
 * the lines would be a knot, so only the chosen model has one, running down the chart.
 * Pointing at a model or pressing its name lights its profile and shows its numbers instead
 * of the average.
 */
import { INDEX_SCALE, MODELS, OVERALL } from "../../../data/gungnir";
import { clamp, damp, mix, smoothstep } from "../../clock";
import { monoReady } from "../ink";
import { Pen } from "./pen";
import type { MountArt } from "../art";

const LAST = OVERALL.length - 1;
const DASH = 0;
const WAVE = 1;
/** Where the languages are rows; the style sheet turns the chart at the same width. */
const ROWS = "(max-width: 720px)";

/** A character of a line: where it is, how far along, its turn and its glyph. */
interface Stroke {
  way: number;
  x: number;
  y: number;
  angle: number;
  glyph: number;
}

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
  const arrived = marks.map(() => false);
  let rows = false;
  let dim = 0;
  let drawn = 0;
  let started = env.calm;
  let picked = -1;
  let pointed = -1;
  let dirty = true;

  const sight = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      sight.disconnect();
      started = true;
    },
    { threshold: 0.4 },
  );
  sight.observe(plot);
  env.signal.addEventListener("abort", () => sight.disconnect(), { once: true });

  /** Where a model's mark for a language is, along the languages: 0 to 1. */
  const along = (model: number, language: number): number =>
    (language + 0.5 + ((model - (MODELS.length - 1) / 2) / MODELS.length) * spread) / (LAST + 1);
  const share = (score: number): number =>
    (score - INDEX_SCALE[0]) / (INDEX_SCALE[1] - INDEX_SCALE[0]);
  /** A model's score, 0 to 1, along the languages: level at every mark, a slope between two. */
  const scoreAt = (model: number, at: number): number => {
    const { scores } = MODELS[model]!;
    const place = clamp((at - along(model, 0)) * (LAST + 1), 0, LAST);
    const i = Math.min(Math.floor(place), LAST - 1);
    return share(mix(scores[i]!, scores[i + 1]!, smoothstep(0.08, 0.92, place - i)));
  };
  const x = (at: number, score: number): number => (rows ? score : at) * pen.width;
  const y = (at: number, score: number): number => (rows ? at : 1 - score) * pen.height;

  let lines: Stroke[][] = [];
  /** Sets the characters of every line, as far apart on a slope as on the level. */
  const lay = (): void => {
    const length = rows ? pen.height : pen.width;
    const pace = pen.width > 700 ? 8.4 : 6.2;
    lines = MODELS.map((_, model) => {
      const strokes: Stroke[] = [];
      let way = along(model, 0) * length;
      while (way < along(model, LAST) * length) {
        const [at, next, before] = [way / length, (way + 1) / length, (way - 1) / length];
        const [score, ahead, behind] = [at, next, before].map((place) => scoreAt(model, place));
        const dx = (x(next, ahead!) - x(before, behind!)) / 2;
        const dy = (y(next, ahead!) - y(before, behind!)) / 2;
        const aside = Math.abs(rows ? dx : dy); // away from the way the river runs
        strokes.push({
          way,
          x: x(at, score!),
          y: y(at, score!),
          angle: Math.atan2(dy, dx),
          glyph: aside < 0.45 ? WAVE : DASH,
        });
        way += pace / Math.hypot(dx, dy);
      }
      return strokes;
    });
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

  /** The model whose line, or whose mark where the lines are hidden, is under the pointer. */
  const nearest = (event: PointerEvent): number => {
    const box = plot.getBoundingClientRect();
    const [left, top] = [event.clientX - box.left, event.clientY - box.top];
    let best = -1;
    let distance = 26;
    for (let model = 0; model < MODELS.length; model++) {
      const { scores } = MODELS[model]!;
      const away = rows
        ? Math.min(
            ...scores.map((score, i) => {
              const at = along(model, i);
              return Math.hypot(x(at, share(score)) - left, y(at, share(score)) - top);
            }),
          )
        : Math.abs(y(0, scoreAt(model, left / pen.width)) - top);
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
      rows = matchMedia(ROWS).matches;
      pen.resize(plot.clientWidth, plot.clientHeight, dpr, width > 700 ? 12 : 9.5);
      lay();
      dirty = true;
    },
    theme() {
      pen.colours();
      dirty = true;
    },
    frame(_time, dt) {
      if (drawn < 1 && (started || env.calm)) {
        drawn = env.calm ? 1 : Math.min(1, drawn + dt / 1.9);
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

      const length = rows ? pen.height : pen.width; // of the way through the languages
      const front = smoothstep(0, 1, drawn) * (length + 160);
      marks.forEach((mark, i) => {
        const language = i % (LAST + 1);
        const there = along((i - language) / (LAST + 1), language) * length < front - 40;
        if (arrived[i] === there) return;
        arrived[i] = there;
        mark.toggleAttribute("data-in", there);
      });
      pen.clear();
      lines.forEach((strokes, i) => {
        const lit = light[i]!;
        const faint = rows ? 0 : mix(0.95, 0.4, dim) * (1 - lit);
        if (lit + faint < 0.02) return;
        for (const { way, x, y, angle, glyph } of strokes) {
          if (way > front) break;
          const near = clamp((front - way) / 140);
          pen.put(glyph, x, y, angle, 0, near * faint);
          pen.put(glyph, x, y, angle, 1, near * lit);
        }
      });
    },
  };
};
