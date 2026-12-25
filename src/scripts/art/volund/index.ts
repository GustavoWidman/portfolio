/**
 * Three runs as three staircases of water, each landing a version of the program that was
 * accepted. They fill once, in the time of the runs. Moving across the chart reads the three
 * speedups at that minute.
 */
import { RUNS, SPEED_SCALE, speedupAt, TIME_SCALE } from "../../../data/volund";
import { clamp, damp, mix, smoothstep } from "../../clock";
import { Pen } from "../gungnir/pen";
import { monoReady } from "../ink";
import type { MountArt } from "../art";

const [DASH, WAVE, DOT, BAR, STEP] = [0, 1, 2, 3, 4];

export const mount: MountArt = async (root, env) => {
  const plot = root.querySelector<HTMLElement>("[data-plot]")!;
  const finals = [...root.querySelectorAll<HTMLElement>("[data-final]")];
  const reads = [...root.querySelectorAll<HTMLElement>("[data-read]")];
  const clock = root.querySelector<HTMLElement>("[data-clock]")!;
  const slider = root.querySelector<HTMLInputElement>("[data-scrub]")!;
  const pen = new Pen(root.querySelector("canvas")!, await monoReady(), "-~.|o", [
    "--water-2",
    "--water",
    "--salmon",
  ]);
  const number = new Intl.NumberFormat(env.lang === "pt" ? "pt-BR" : "en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const best = RUNS.reduce((top, run, i) => (run.final > RUNS[top]!.final ? i : top), 0);
  let drawn = 0;
  let started = env.calm;
  let read = -1; // seconds under the pointer
  let reading = 0;
  let line = 0;
  let dirty = true;

  new IntersectionObserver(
    (entries, observer) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      started = true;
    },
    { threshold: 0.4 },
  ).observe(plot);

  const across = (seconds: number): number =>
    ((seconds - TIME_SCALE[0]) / (TIME_SCALE[1] - TIME_SCALE[0])) * pen.width;
  const up = (speedup: number): number =>
    (1 - (speedup - SPEED_SCALE[0]) / (SPEED_SCALE[1] - SPEED_SCALE[0])) * pen.height;

  const show = (seconds: number): void => {
    read = seconds;
    dirty = true;
    root.toggleAttribute("data-reading", seconds >= 0);
    if (seconds >= 0) {
      const x = across(seconds);
      // Values that would touch are pushed apart, the highest first.
      let above = -Infinity;
      RUNS.map((run, i) => ({ i, speedup: speedupAt(run, Math.min(seconds, run.end)) }))
        .sort((a, b) => b.speedup - a.speedup)
        .forEach(({ i, speedup }) => {
          const y = Math.max(up(speedup), above + 20);
          above = y;
          const label = reads[i]!;
          label.textContent = `${number.format(speedup)}×`;
          label.style.transform = `translate(${x}px, ${y}px)`;
        });
      const minutes = Math.round(seconds / 60);
      clock.textContent = `${minutes} min`;
      clock.style.transform = `translateX(${clamp(x, 18, pen.width - 18)}px)`;
      root.toggleAttribute("data-flip", x > pen.width - 70);
      slider.value = String(minutes);
      slider.setAttribute(
        "aria-valuetext",
        `${clock.textContent}: ${reads.map((label) => label.textContent).join(", ")}`,
      );
    }
    env.redraw();
  };
  const under = (event: PointerEvent): number => {
    const box = plot.getBoundingClientRect();
    return clamp((event.clientX - box.left) / box.width) * TIME_SCALE[1];
  };
  let leaving = 0;
  const point = (event: PointerEvent): void => {
    clearTimeout(leaving);
    if (drawn === 1) show(under(event));
  };
  plot.addEventListener("pointermove", point);
  plot.addEventListener("pointerdown", point);
  plot.addEventListener("pointerleave", (event) => {
    // A finger covers what it points at: the reading stays a while after it lifts.
    clearTimeout(leaving);
    leaving = window.setTimeout(() => show(-1), event.pointerType === "mouse" ? 0 : 2600);
  });
  slider.addEventListener("input", () => show(Number(slider.value) * 60));
  slider.addEventListener(
    "focus",
    () => slider.matches(":focus-visible") && show(Number(slider.value) * 60),
  );
  slider.addEventListener("blur", () => show(-1));

  return {
    resize(width, _height, dpr) {
      pen.resize(plot.clientWidth, plot.clientHeight, dpr, width > 560 ? 12 : 10);
      dirty = true;
      if (read >= 0) show(read);
    },
    theme() {
      pen.colours();
      dirty = true;
    },
    frame(_time, dt) {
      if (env.calm) drawn = 1;
      else if (started && drawn < 1) {
        drawn = Math.min(1, drawn + dt / 2.6);
        dirty = true;
      }
      const wanted = read >= 0 ? 1 : 0;
      if (reading !== wanted) {
        reading =
          env.calm || Math.abs(reading - wanted) < 0.01 ? wanted : damp(reading, wanted, 14, dt);
        dirty = true;
      }
      if (read >= 0) line = across(read);
      if (!dirty) return;
      dirty = false;

      const front = smoothstep(0, 1, drawn) * (pen.width + 90);
      const pace = pen.width > 480 ? 8.4 : 6.6;
      pen.clear();
      RUNS.forEach((run, i) => {
        const ink = i === best ? 2 : 1;
        const strength = i === 0 ? 0.6 : 1; // the first run is the quietest
        finals[i]!.toggleAttribute("data-in", across(run.end) < front - 40);
        const levels = [{ seconds: 0, speedup: 1 }, ...run.steps];
        levels.forEach((level, k) => {
          const x0 = across(level.seconds);
          const x1 = across(levels[k + 1]?.seconds ?? run.end);
          const y = up(level.speedup);
          if (x0 > front) return;
          if (k > 0) {
            // The water rises to the new level.
            const from = up(levels[k - 1]!.speedup);
            const risen = smoothstep(0, 70, front - x0);
            for (let at = from - pace; at > mix(from, y, risen) + 4; at -= pace)
              pen.put(BAR, x0, at, 0, ink, 0.5 * strength);
            pen.put(STEP, x0, mix(from, y, risen), 0, ink, strength);
          }
          for (let x = x0 + (k ? pace * 1.2 : 0); x < Math.min(x1 - pace * 0.4, front); x += pace) {
            const near = clamp((front - x) / 90);
            pen.put(WAVE, x, y, 0, ink, near * strength * (k ? 1 : 0.7));
            // Under the surface, thinner with depth.
            if (k)
              for (let row = 1; row < 5; row++)
                if ((Math.round(x / pace) + row * 2) % (row + 1) === 0 && y + row * 9 < up(1) - 5)
                  pen.put(
                    row < 3 ? DASH : DOT,
                    x,
                    y + row * 9,
                    0,
                    i === best ? 2 : 0,
                    near * (0.62 - row * 0.12),
                  );
          }
        });
        // From the end of the run to its number: the last version, tested again.
        const level = up(run.final);
        for (let x = across(run.end) + pace; x < Math.min(pen.width + 6, front); x += pace)
          pen.put(DOT, x, level, 0, ink, clamp((front - x) / 90) * 0.7);
      });
      if (reading > 0.01)
        for (let y = 4; y < pen.height; y += 11) pen.put(BAR, line, y, 0, 0, reading * 0.9);
    },
  };
};
