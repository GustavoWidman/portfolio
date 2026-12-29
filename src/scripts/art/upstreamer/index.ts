/**
 * A race of streams: one lane of water per server, as long as its requests per second and as
 * fast. The names and numbers are the page's own text, moved along with the water; the canvas
 * draws only the water.
 */
import { BENCHMARKS, COPY, SUBJECT, pickLanes } from "../../../data/upstreamer";
import { clamp, smoothstep } from "../../clock";
import { monoReady, token } from "../ink";
import { written } from "./number";
import { Spring } from "./spring";
import { breather, brisk } from "../../spare";
import { ROWS, flow, sheet } from "./water";
import type { Art, ArtEnv } from "../art";
import type { Metrics } from "./water";

interface Lane {
  server: string;
  item: HTMLElement;
  value: HTMLElement;
  hit: HTMLButtonElement;
  y: Spring;
  height: Spring;
  length: Spring;
  /** How much of it is there: 0 for a lane that does not fit, less than 1 beside a comparison. */
  ink: Spring;
  shift: number;
  rank: number;
  /** Row of the sheet it starts at, so neighbours do not look alike. */
  seed: number;
  /** Has a number in this benchmark. */
  runs: boolean;
  /** Its text is where it belongs. */
  rests: boolean;
}

/** On a phone a lane needs height for a finger and not every server fits. */
const phone = matchMedia("(max-width: 720px)");

export async function mount(root: HTMLElement, env: ArtEnv): Promise<Art> {
  const breathe = breather();
  const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const field = find(".ups__field");
  const list = find(".ups__lanes");
  const canvas = find<HTMLCanvasElement>("canvas");
  const best = find("[data-best]");
  const unit = find("[data-unit]");
  const note = find("[data-note]");
  const more = find<HTMLButtonElement>("[data-all]");
  const label = more.firstElementChild!;
  const tabs = [...root.querySelectorAll<HTMLButtonElement>("[data-tab]")];
  const ink = canvas.getContext("2d")!;
  let copy = COPY[env.lang];
  const family = await monoReady();

  let benchmark = BENCHMARKS[0]!;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let names = 0;
  let metrics: Metrics;
  /** What the present sheets were drawn for. */
  let made: Metrics;
  let salmon: HTMLCanvasElement;
  let water: HTMLCanvasElement;
  /** Counts the times the sheets were ordered; an order that is not the last one is dropped. */
  let order = 0;
  let all = false;
  let against: Lane | undefined;
  const split = new Spring();
  const count = new Spring(benchmark.results[0]![1]);
  let said = "";

  /** `shown` in the last frame; the page's own text only moves with it, or while a lane does. */
  let seen = -1;

  const lanes = [...list.children].map((item, i): Lane => {
    const hit = document.createElement("button");
    hit.type = "button";
    hit.className = "ups__hit";
    item.append(hit);
    return {
      server: (item as HTMLElement).dataset.server!,
      item: item as HTMLElement,
      value: item.querySelector<HTMLElement>(".ups__value")!,
      hit,
      y: new Spring(),
      height: new Spring(),
      length: new Spring(),
      ink: new Spring(1),
      shift: i * 397,
      rank: i,
      seed: (i * 5) % ROWS,
      runs: true,
      rests: false,
    };
  });
  const subject = lanes.find((lane) => lane.server === SUBJECT)!;

  /** The number of the subject, or how many times faster it is than the lane under the pointer. */
  const headline = (): void => {
    let text = written(count.value, env.lang);
    let label: string = benchmark.unit?.[env.lang] ?? copy.unit;
    if (against) {
      const other = benchmark.results.find(([server]) => server === against!.server)![1];
      const ratio =
        Math.floor((benchmark.results[0]![1] / other) * 10 + (benchmark.atLeast ? 0 : 0.5)) / 10;
      text = `${written(ratio, env.lang, 1)}\u00d7`;
      label = copy.times(against.server) + (benchmark.atLeast ? ` ${copy.orMore}` : "");
    }
    if (text + label === said) return;
    said = text + label;
    best.textContent = text;
    unit.textContent = label;
  };

  /**
   * The field gives way to the note under it, which can take a second line. The canvas goes on
   * below it as far as there are lanes, on their way into a field that has become lower.
   */
  const measure = (): void => {
    width = field.clientWidth;
    height = field.clientHeight;
    let deep = height;
    for (const { y, height, ink } of lanes)
      if (ink.value > 0) deep = Math.max(deep, y.value + height.value);
    canvas.style.height = `${deep}px`;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(deep * dpr);
  };

  /** Where every lane belongs for the benchmark and the size of the field. */
  const place = (snap: boolean): void => {
    if (!width) return;
    if (snap) seen = -1;
    const narrow = phone.matches;
    const roomForAll = height >= 26 + 15.5 * (lanes.length - 1);
    const roomy = Math.floor((height - 44) / 29) + 1;
    // A low field sets fewer lanes close together rather than showing only two or three.
    const low = !narrow && height < 86 + 16 * (lanes.length - 1);
    const tight = low || (narrow && (all || roomy < 5));
    const some = !narrow
      ? Math.min(lanes.length, Math.max(2, Math.floor((height - 38) / 15.5) + 1))
      : Math.max(2, Math.min(6, tight ? Math.floor((height - 26) / 18) + 1 : roomy));
    const count = all ? Math.min(lanes.length, Math.floor((height - 26) / 15.5) + 1) : some;
    const shown = pickLanes(benchmark, count);
    for (const { server } of lanes) if (shown.size < count) shown.add(server);
    more.hidden = !narrow && some === lanes.length;
    more.disabled = !narrow || (!all && !roomForAll);
    label.textContent = all
      ? copy.fewer
      : copy.some(some, lanes.length) + (narrow && roomForAll ? `, ${copy.all}` : "");
    root.toggleAttribute("data-tight", tight);

    const gap = narrow ? 4 : low ? 8 : 14;
    const top = !narrow ? clamp(height - gap - 16 * (some - 1), 30, 72) : tight ? 22 : 38;
    const row = Math.min(38, (height - top - gap) / (count - 1));
    const most = benchmark.results[0]![1];
    // One scale for every lane, as long as the field allows with the numbers beside them.
    let full = width - names;
    for (const [server, value] of benchmark.results.slice(1)) {
      const lane = lanes.find((item) => item.server === server)!;
      full = Math.min(full, ((width - names - 10 - lane.value.offsetWidth) * most) / value);
    }
    let y = top + gap;
    for (const lane of [...lanes].sort((a, b) => a.rank - b.rank)) {
      const result = benchmark.results.find(([server]) => server === lane.server);
      const on = shown.has(lane.server);
      lane.runs = result !== undefined;
      lane.length.target = result ? (full * result[1]) / most : 0;
      lane.height.target = lane === subject ? top : row;
      lane.y.target = lane === subject ? 0 : on ? y : height;
      lane.ink.target = on ? 1 : 0;
      lane.item.toggleAttribute("data-off", !on);
      lane.hit.disabled = !on || !result || lane === subject;
      if (on && lane !== subject) y += row;
      if (snap) for (const spring of [lane.y, lane.height, lane.length, lane.ink]) spring.snap();
    }
  };

  const compare = (lane: Lane | undefined): void => {
    if (lane === against) return;
    against?.item.removeAttribute("data-against");
    against = lane;
    lane?.item.setAttribute("data-against", "");
    root.toggleAttribute("data-comparing", lane !== undefined);
    split.target = lane?.length.target ?? 0;
    if (env.calm) split.snap();
    headline();
    env.redraw();
  };

  /** What the lanes and the note say of the benchmark. */
  const say = (): void => {
    note.textContent = benchmark.note[env.lang];
    const most = benchmark.results[0]![1];
    for (const lane of lanes) {
      const value = benchmark.results.find(([server]) => server === lane.server)?.[1];
      lane.value.textContent =
        value === undefined ? (benchmark.absent?.why[env.lang] ?? "") : written(value, env.lang);
      if (value !== undefined)
        lane.hit.ariaLabel = `${SUBJECT}: ${written(most / value, env.lang, 1).replace(/\D0$/, "")}\u00d7 ${copy.times(lane.server)}`;
    }
  };

  const show = (id: string): void => {
    benchmark = BENCHMARKS.find((item) => item.id === id) ?? benchmark;
    compare(undefined);
    for (const tab of tabs)
      tab.setAttribute("aria-pressed", String(tab.dataset.tab === benchmark.id));
    say();
    const order = benchmark.results.map(([server]) => server);
    let behind = order.length;
    for (const lane of lanes) {
      const rank = order.indexOf(lane.server);
      lane.rank = rank < 0 ? behind++ : rank;
      lane.item.toggleAttribute("data-absent", rank < 0);
    }
    list.append(...[...lanes].sort((a, b) => a.rank - b.rank).map((lane) => lane.item));
    count.target = benchmark.results[0]![1];
    if (names) {
      measure();
      place(env.calm);
    }
    if (env.calm) count.snap();
    headline();
    env.redraw();
  };

  for (const tab of tabs) tab.addEventListener("click", () => show(tab.dataset.tab!));
  more.addEventListener("click", () => {
    all = !all;
    compare(undefined);
    place(env.calm);
    env.redraw();
  });
  for (const lane of lanes) {
    lane.hit.addEventListener(
      "pointerenter",
      (event) => event.pointerType === "mouse" && compare(lane),
    );
    lane.hit.addEventListener(
      "pointerleave",
      (event) => event.pointerType === "mouse" && compare(undefined),
    );
    lane.hit.addEventListener("focus", () => lane.hit.matches(":focus-visible") && compare(lane));
    lane.hit.addEventListener("blur", () => compare(undefined));
    lane.hit.addEventListener("click", (event) => {
      const byTouch = (event as PointerEvent).pointerType === "touch";
      compare(byTouch && lane === against ? undefined : lane);
    });
  }
  document.addEventListener(
    "pointerdown",
    (event) => {
      if (against && !field.contains(event.target as Node)) compare(undefined);
    },
    { signal: env.signal },
  );

  const fit = (ratio: number): Metrics => {
    const narrow = phone.matches;
    const dpr = Math.min(ratio, narrow ? 3 : 2);
    const line = Math.round((narrow ? 6.6 : 8) * dpr) / dpr;
    return { cell: narrow ? 5 : 6, line, dpr, family, weight: 400 };
  };

  /** Gives the sheets that are drawn already the colours of the page as they are now. */
  const tint = (): void => {
    for (const [one, name] of [
      [salmon, "--salmon"],
      [water, "--water"],
    ] as const) {
      const on = one.getContext("2d")!;
      on.globalAlpha = 1;
      on.globalCompositeOperation = "source-in";
      on.fillStyle = token(name, root);
      on.fillRect(0, 0, one.width, one.height);
    }
  };

  /** Draws the sheets a few rows at a time; until they are done the last ones serve. */
  const colours = async (breathe = brisk()): Promise<void> => {
    const mine = ++order;
    const next = metrics;
    const works = [
      sheet(token("--salmon", root), { ...next, weight: 700 }),
      sheet(token("--water", root), next),
    ];
    const done: HTMLCanvasElement[] = [];
    for (const work of works) {
      let step = work.next();
      for (; !step.done; step = work.next()) {
        await breathe();
        if (mine !== order || env.signal.aborted) return;
      }
      done.push(step.value);
    }
    [salmon, water] = done as [HTMLCanvasElement, HTMLCanvasElement];
    made = next;
    tint(); // the theme may have changed since
    env.redraw();
  };

  const draw = (lane: Lane, shown: number): void => {
    const { cell, line } = made;
    const deep = Math.max(
      1,
      Math.min(ROWS, Math.floor((lane.height.value * (lane === subject ? 0.98 : 0.74)) / line)),
    );
    const length = Math.round(lane.length.value * shown * dpr);
    const strength = lane.ink.value * (lane === subject || !against || lane === against ? 1 : 0.4);
    if (length < 1 || strength < 0.01) return;
    const step = Math.round(line * dpr);
    const top = Math.round((lane.y.value + (lane.height.value - deep * line) / 2) * dpr);
    const left = Math.round(names * dpr);
    const cut = lane === subject ? Math.min(length, Math.round(split.value * dpr)) : length;
    for (let i = 0; i < deep; i++) {
      // Water runs faster in the middle of a channel than along its banks.
      const off = deep > 2 ? ((i + 0.5) / deep) * 2 - 1 : 0;
      const pace = deep > 2 ? 1.22 * (1 - 0.54 * off * off) : 1;
      let shift = (lane.shift * pace + i * 61 * cell) * dpr;
      if (dpr >= 2) shift = Math.round(shift);
      const row = (lane.seed + i) % ROWS;
      ink.globalAlpha = strength * (lane === subject ? 0.5 : 0.86);
      if (cut > 0) flow(ink, water, row, step, left, top + i * step, 0, cut, shift);
      ink.globalAlpha = strength;
      if (cut < length) flow(ink, salmon, row, step, left, top + i * step, cut, length, shift);
    }
  };

  await breathe();
  show(benchmark.id);
  metrics = fit(Math.min(devicePixelRatio || 1, 3));
  await breathe();
  await colours(breathe);

  return {
    resize(_width, _height, ratio) {
      const next = fit(ratio);
      dpr = next.dpr;
      names = parseFloat(getComputedStyle(root).getPropertyValue("--names"));
      const was = width;
      measure();
      const same = next.cell === metrics.cell && next.dpr === metrics.dpr;
      metrics = next;
      if (!same) void colours();
      // Only its height changes with the words around it: the lanes swim to their new places.
      place(env.calm || width !== was);
    },
    theme: tint,
    retell() {
      copy = COPY[env.lang];
      say();
      headline();
      if (!names) return;
      measure();
      place(env.calm);
    },
    frame(_time, step, shown) {
      ink.clearRect(0, 0, canvas.width, canvas.height);
      if (count.value !== count.target) {
        count.step(step, 11);
        if (Math.abs(count.value / count.target - 1) < 0.001 || env.calm) count.snap();
        headline();
      }
      split.step(step, 12);
      const fast = (phone.matches ? 0.42 : 0.36) * width;
      const arriving = shown !== seen;
      seen = shown;
      for (const lane of lanes) {
        lane.y.step(step);
        lane.height.step(step);
        lane.length.step(step);
        lane.ink.step(step, 14);
        const late = lane.rank * 0.035;
        const there = smoothstep(late, 0.62 + late, shown);
        lane.shift += (lane.length.value / width) * fast * step;
        draw(lane, there);
        const { y, height, length, ink: strength } = lane;
        const rests = y.still && height.still && length.still && strength.still;
        if (rests && lane.rests && !arriving) continue;
        lane.rests = rests;
        const { style } = lane.item;
        style.transform = `translateY(${lane.y.value.toFixed(2)}px)`;
        style.height = `${lane.height.value.toFixed(1)}px`;
        style.opacity = (lane.ink.value * there).toFixed(3);
        lane.value.style.transform = `translateX(${(lane.length.value * there).toFixed(1)}px)`;
      }
      if (arriving) root.style.setProperty("--there", clamp(shown * 1.6 - 0.3).toFixed(3));
    },
  };
}
