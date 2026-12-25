/**
 * A boot race at real speed. Two logs run down the same clock, linux and epitaph, and each
 * stops when nginx is up, so the finished columns are a chart of the two times. The race runs
 * once as the picture arrives and again on a press; at rest nothing is drawn.
 */
import { BOOT, SIDES, milestones, milliseconds } from "../../../data/epitaph";
import { clamp } from "../../clock";
import { monoReady, token } from "../ink";
import { drawLog } from "./log";
import type { Side } from "../../../data/epitaph";
import type { Art, ArtEnv } from "../art";

interface Column {
  side: Side;
  element: HTMLElement;
  time: HTMLElement;
  clock: HTMLElement;
  log?: HTMLCanvasElement;
  left: number;
  width: number;
  /** Length of its boot, in CSS pixels. */
  height: number;
  written: number;
}

/** Lines of the shorter log for so many of the longer one, on the same scale. */
const share = (rows: number): number => (rows * BOOT.epitaph) / BOOT.linux;
const rounding = (rows: number): number => Math.abs(share(rows) - Math.round(share(rows)));

/** The most lines that fit such that both boots are close to a whole number of them. */
function wholeLines(most: number): number {
  let best = most;
  for (let rows = most; rows > most - 3; rows--) if (rounding(rows) < rounding(best)) best = rows;
  return best;
}

/** Where the race stands before it has run. */
const WAITING = -1;

export async function mount(root: HTMLElement, env: ArtEnv): Promise<Art> {
  const race = root.querySelector<HTMLElement>(".epi__race")!;
  const canvas = race.querySelector("canvas")!;
  const pen = canvas.getContext("2d")!;
  const family = await monoReady();
  const columns = SIDES.map((side): Column => {
    const element = race.querySelector<HTMLElement>(`[data-side="${side}"]`)!;
    return {
      side,
      element,
      time: element.querySelector<HTMLElement>(".epi__time")!,
      clock: element.querySelector<HTMLElement>("[data-clock]")!,
      left: 0,
      width: 0,
      height: 0,
      written: BOOT[side],
    };
  });
  const [linux, epitaph] = columns as [Column, Column];

  let dpr = 1;
  let line = 10;
  let cell = 6;
  let top = 0;
  /** Milliseconds since the kernels started, and how fast they pass. */
  let now: number = env.calm ? BOOT.linux : WAITING;
  let speed = 1;
  let wait = 0;
  let stale = true;
  let seen = -1;

  const colours = (): void => {
    const mark = token("--water", root);
    const word = token("--fg", root);
    const time = token("--fg-3", root);
    const salmon = token("--salmon", root);
    const names = milestones(Math.round(epitaph.height / line));
    for (const column of columns) {
      const { side, width, height } = column;
      if (!width) continue;
      const last = side === "epitaph" ? salmon : word;
      column.log = drawLog(
        { width, height, length: BOOT[side], names, cell, line, dpr, family },
        { mark, word, time, last },
      );
    }
    stale = true;
  };

  const run = (at: number): void => {
    if (env.calm) {
      now = BOOT.linux;
    } else {
      now = 0;
      speed = at;
      root.toggleAttribute("data-slow", at < 1);
    }
    stale = true;
    env.redraw();
  };
  for (const button of root.querySelectorAll<HTMLButtonElement>("[data-run]")) {
    button.addEventListener("click", () => run(Number(button.dataset.run)));
  }

  /** Puts the time at the foot of a column and says whether its boot is over. */
  const clock = (column: Column): void => {
    const ends = BOOT[column.side];
    const at = clamp(now, 0, ends);
    const over = now >= ends;
    if (Math.round(at) !== column.written) {
      column.written = Math.round(at);
      column.clock.textContent = milliseconds(at);
    }
    column.element.toggleAttribute("data-over", over);
    column.time.style.transform = `translateY(${(top + (at / ends) * column.height).toFixed(1)}px)`;
  };

  const draw = (shown: number): void => {
    pen.clearRect(0, 0, canvas.width, canvas.height);
    for (const { side, log, left, height } of columns) {
      if (!log) continue;
      const lines = Math.round(height / line);
      const done = clamp(now / BOOT[side]) * lines;
      const whole = Math.floor(done);
      const x = Math.round(left * dpr);
      const y = Math.round(top * dpr);
      const step = line * dpr;
      if (now < 0) continue;
      for (let row = 0; row <= Math.min(whole, lines - 1); row++) {
        // Leaving, the log runs off its lines to the right, the last ones first.
        const stays = clamp(shown * 2 - (row / lines) * 0.7 - 0.3);
        const written = row < whole ? 1 : done - whole;
        const wide = Math.floor(log.width * Math.min(written, stays));
        if (wide < 1) continue;
        pen.drawImage(log, 0, row * step, wide, step, x, y + row * step, wide, step);
      }
    }
  };

  return {
    resize(width, _height, ratio) {
      const small = width < 480;
      dpr = Math.min(ratio, small ? 3 : 2);
      const box = race.getBoundingClientRect();
      canvas.width = Math.round(race.clientWidth * dpr);
      canvas.height = Math.round(race.clientHeight * dpr);
      const log = linux.element.querySelector<HTMLElement>(".epi__log")!.getBoundingClientRect();
      top = Math.round(log.top - box.top);
      const room = log.height;
      const rows = wholeLines(clamp(Math.floor(room / (small ? 9 : 11)), 12, 46));
      line = Math.floor((room / rows) * dpr) / dpr;
      cell = Math.min(small ? 5 : 6.2, line * 0.62);
      for (const column of columns) {
        const side = column.element.getBoundingClientRect();
        column.left = side.left - box.left;
        column.width = side.width;
        // Whole lines, on one scale: linux fills the column.
        column.height = (column.side === "linux" ? rows : Math.round(share(rows))) * line;
      }
      colours();
    },
    theme: colours,
    frame(_time, step, shown) {
      if (env.calm) now = BOOT.linux;
      else if (now === WAITING) {
        // A breath after it settles, so the eye is on it.
        wait = shown > 0.9 ? wait + step : 0;
        if (wait > 0.35) run(1);
      } else if (shown < 0.02) {
        now = WAITING;
        wait = 0;
        stale = true;
      } else if (now < BOOT.linux) {
        now = Math.min(BOOT.linux, now + step * 1000 * speed);
        stale = true;
      }
      if (shown !== seen) stale = true;
      if (!stale) return;
      stale = false;
      seen = shown;
      root.style.setProperty("--there", clamp(shown * 1.6 - 0.4).toFixed(3));
      root.toggleAttribute("data-waiting", now === WAITING);
      clock(linux);
      clock(epitaph);
      draw(shown);
    },
  };
}
