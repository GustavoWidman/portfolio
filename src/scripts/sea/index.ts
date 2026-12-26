/**
 * The sea at the end of a page: tonight's moon, or the sun in the light theme, lying
 * on the swell. The scroll gathers it: scattered over the water while the visitor arrives,
 * whole when the page rests at its end. The salmon has come down the river with the visitor:
 * once they are there it leaps over the reflection and goes under with a splash. A pointer
 * leaves rings, and copying the address sends one across the water and the salmon up again.
 *
 * It is made while the page is idle, on a canvas of a few pixels that takes its full size
 * when the water is a screen away. Nobody may look at it for a long time, so it is the first to
 * lose its graphics when the page asks for too many: it then starts over, on another canvas,
 * once the visitor comes near.
 */
import { monoReady, rgb } from "../art/ink";
import { link, onLoss, webgl } from "../art/link";
import { pace } from "../art/pace";
import { clamp, damp, mix, onFrame, smoothstep } from "../clock";
import { resolveTheme } from "../features/theme";
import { fadeOver } from "../dusk";
import { claimGround } from "../ground";
import { calm, onCalm } from "../motion";
import { cell as cellFor, inks, NARROW } from "../river/look";
import { onSight } from "../sight";
import { breather, idler } from "../spare";
import { DISC, moonDisc, sunDisc } from "./moon";
import {
  CLEAR,
  DROPS,
  DROPS_VERTEX,
  FISH,
  FISH_VERTEX,
  GLYPH_FRAGMENT,
  GLYPH_VERTEX,
  GROUND_FRAGMENT,
  GROUND_VERTEX,
  LIGHT_GLYPHS,
  RINGS,
  WATER_GLYPHS,
} from "./water";
import type { Program } from "../art/link";
import type { Theme } from "../features/theme";

type Color = readonly [number, number, number];

/** What the tokens do not have: the two grounds of the water and the colours of the light. */
const PALETTE = {
  dark: {
    ground: "#0c181b",
    deep: "#091215",
    glint: "#f6f1e3",
    ember: "#7fa3a6",
    washed: "#f6f1e3",
    wash: 0.24,
    stretch: 1.4,
  },
  light: {
    ground: "#e0eced",
    deep: "#d5e4e6",
    glint: "#e8a24a",
    ember: "#d9704c",
    washed: "#fff1cf",
    wash: 0.95,
    stretch: 2,
  },
} as const;
/** The moment shown while motion is off. */
const STILL_TIME = 41.5;
/** The leap from the nose out of the water to the tail back in it. */
const LEAP_SECONDS = 1.45;
/** How long the page rests at its end before that. */
const REST_SECONDS = 0.45;
/** The visitor has been away from the end once less than this of the light was gathered. */
const LEFT = 0.4;
/** How high the salmon goes, in radii of the light, and what pulls the drops down, in pixels. */
const RISE = 1.2;
const PULL = 1050;
/** Longer than any drop is in the air. */
const SPRAY_SECONDS = 1.3;
const MAX_PIXELS = 5.2e6;
/** How far from the window the sea is made ready. */
const NEAR = "120% 0px";
/** Middle of the bar at the top, and how much of the sea's top edge is still river. */
const BAR = 28;
const FADE = 120;

/** What the water reflects in each theme, as bytes. */
let discs: Record<Theme, Uint8Array> | undefined;

interface Ring {
  x: number;
  y: number;
  age: number;
  life: number;
  speed: number;
  strength: number;
}

export async function start(root: HTMLElement): Promise<void> {
  const foot = root.parentElement!;
  const canvas = root.querySelector("canvas")!;
  const family = await monoReady();
  const [quick, slow] = [breather(), idler()];
  const breathe = (): Promise<void> | undefined => (near ? quick() : slow());
  const context = webgl(canvas, {
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
  });
  if (!context) return;
  const gl = context;
  const life = new AbortController();
  const { signal } = life;

  let ground: Program;
  let glyphs: Program;
  let fish: Program;
  let drops: Program;
  let atlas: WebGLTexture;
  /** Size of the characters on the atlas, in device pixels. */
  let cut = 0;
  let skies: Record<Theme, WebGLTexture>;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let unit = 1;
  let font = 15;
  let cell = 9;
  let line = 18;
  let columns = 0;
  let rows = 0;
  /** Where the page ends, and how long before that the light begins to gather. */
  let bottom = 0;
  let travel = 1;
  let disc = { x: 0, y: 0, r: 100 };
  let gathered = 0;
  /** How far the leap is, from 0 to 1, or -1. */
  let leap = -1;
  /** To the right (1) or to the left (-1). */
  let ahead = 1;
  /** How far along its curve the nose is when the tail is under water, which it enters at 1. */
  let under = 1.3;
  /** How long the page has been at its end, or -1 after the leap until the visitor leaves. */
  let rested = 0;
  /** Within a screen of the window, or it has been: the canvas has its full size. */
  let near = false;
  let visible = false;
  let ready = false;
  let stop: (() => void) | undefined;
  let scrolled = 0;
  const due = pace();
  const rings: Ring[] = [];
  const ringData = new Float32Array(RINGS * 4);
  const clearData = new Float32Array(CLEAR * 4);
  /** The two splashes of a leap: place, seconds since (-1 before), and height. */
  const bursts = new Float32Array(DROPS.length * 4).fill(-1);

  const each = (run: (at: Program["at"]) => void): void => {
    for (const program of [ground, glyphs, fish, drops]) {
      program.use();
      run(program.at);
    }
  };

  const texture = (unitIndex: number): WebGLTexture => {
    const made = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unitIndex);
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return made;
  };

  const drawAtlas = (): void => {
    const all = [...WATER_GLYPHS, ...LIGHT_GLYPHS];
    const size = Math.round(font * 1.24 * dpr);
    if (cut === font * dpr) return;
    cut = font * dpr;
    const sheet = document.createElement("canvas");
    sheet.width = size * all.length;
    sheet.height = size;
    const ink = sheet.getContext("2d")!;
    ink.textAlign = "center";
    ink.textBaseline = "middle";
    ink.fillStyle = "#fff";
    all.forEach((glyph, i) => {
      ink.font = `${i < WATER_GLYPHS.length ? 400 : 700} ${font * dpr}px ${family}`;
      ink.fillText(glyph, (i + 0.5) * size, size / 2);
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet);
  };

  const colours = (): void => {
    const theme = resolveTheme();
    const own = PALETTE[theme];
    const { deep, pale, salmon } = inks();
    // A program ignores the colours it has no place for.
    const set = (at: WebGLUniformLocation | null, color: Color): void => gl.uniform3f(at, ...color);
    each((at) => {
      set(at("uGround"), rgb(own.ground));
      set(at("uDeep"), rgb(own.deep));
      set(at("uGlint"), rgb(own.glint));
      set(at("uEmber"), rgb(own.ember));
      set(at("uWashed"), rgb(own.washed));
      set(at("uLine"), deep);
      set(at("uFaint"), pale);
      set(at("uSalmon"), salmon);
      gl.uniform1f(at("uWash"), own.wash);
      gl.uniform4f(at("uDisc"), disc.x, disc.y, disc.r, own.stretch);
    });
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, skies[theme]);
  };

  const paintSky = (sky: WebGLTexture, data: Uint8Array): void => {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, sky);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, DISC, DISC, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  };

  /** Gives the canvas its size, which empties it. */
  const open = (): void => {
    const [across, down] = near ? [Math.round(width * dpr), Math.round(height * dpr)] : [8, 8];
    if (canvas.width === across && canvas.height === down) return;
    canvas.width = across;
    canvas.height = down;
    gl.viewport(0, 0, across, down);
  };

  const measure = (): void => {
    const box = root.getBoundingClientRect();
    const small = box.width < NARROW;
    const look = cellFor(box.width);
    width = box.width;
    height = box.height;
    unit = small ? 0.72 : 1;
    font = look.font;
    cell = look.step;
    line = look.line * 1.7;
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (width * height)));
    open();
    columns = Math.ceil(width / cell) + 1;
    rows = Math.ceil((height / line) * 2) + 4;

    const texts = [...foot.querySelectorAll<HTMLElement>("[data-calm]")].map((text) =>
      text.getBoundingClientRect(),
    );
    clearData.fill(-1e4);
    texts.slice(0, CLEAR).forEach((text, i) => {
      clearData.set(
        [text.left - box.left, text.top - box.top, text.right - box.left, text.bottom - box.top],
        i * 4,
      );
    });
    // The reflection takes the open water above the address, in the last screen of the page.
    // Not `innerHeight`, which changes as a phone's browser folds its bars.
    const screen = Math.min(
      parseFloat(getComputedStyle(foot).minHeight) || innerHeight,
      foot.offsetHeight,
    );
    const top = height - screen + 64;
    const address = foot.querySelector("[data-copy-mail]")!.getBoundingClientRect().top - box.top;
    const room = address - top;
    if (room > 200) {
      const r = small ? Math.min(width * 0.37, room * 0.4) : Math.min(width * 0.18, room * 0.44);
      disc = {
        x: small ? width - r * 1.32 : width - Math.max(r * 1.45, width * 0.25),
        y: top + room * (small ? 0.45 : 0.5),
        r,
      };
    } else {
      const r = screen * 0.3;
      disc = { x: width - r * 1.5, y: height - screen * 0.5, r };
    }
    bottom = scrollY + box.bottom;
    travel = screen * 0.92;

    drawAtlas();
    const mouth = parseFloat(getComputedStyle(root).getPropertyValue("--mouth")) || 200;
    each((at) => {
      gl.uniform2f(at("uSize"), width, height);
      gl.uniform1f(at("uUnit"), unit);
      gl.uniform1f(at("uFade"), mouth);
      gl.uniform1f(at("uDpr"), dpr);
      gl.uniform4fv(at("uClear"), clearData);
      gl.uniform2f(at("uCell"), cell, line);
      gl.uniform1i(at("uCols"), columns);
      gl.uniform1i(at("uSky"), 1);
      gl.uniform1i(at("uAtlas"), 0);
      gl.uniform1f(at("uCount"), WATER_GLYPHS.length + LIGHT_GLYPHS.length);
    });
    glyphs.use();
    gl.uniform1f(glyphs.at("uBox"), font * 1.24);
    fish.use();
    const length = Math.max(110, disc.r * 0.82);
    gl.uniform1f(fish.at("uBox"), Math.max(11, length * 0.075));
    gl.uniform1f(fish.at("uLength"), length);
    drops.use();
    gl.uniform1f(drops.at("uBox"), font * 1.24);
    aim(length);
    colours();
  };

  /** Lays the curve of the leap over the light, away from the side the salmon came in on. */
  const aim = (length = Math.max(110, disc.r * 0.82)): void => {
    const { x, y, r } = disc;
    const inside = (at: number): number => clamp(at, width * 0.06, width * 0.94);
    const from = [inside(x - ahead * r * (ahead > 0 ? 1.45 : 0.85)), y + r * 0.52] as const;
    const to = [inside(x + ahead * r * (ahead > 0 ? 0.5 : 1.35)), y + r * 0.6] as const;
    const bend = [(from[0] + to[0]) / 2, y - r * (RISE * 2 - 0.56)] as const;
    under = 1 + (length / (2 * Math.hypot(to[0] - bend[0], to[1] - bend[1]))) * 1.06;
    fish.use();
    gl.uniform2f(fish.at("uFrom"), ...from);
    gl.uniform2f(fish.at("uBend"), ...bend);
    gl.uniform2f(fish.at("uTo"), ...to);
    drops.use();
    gl.uniform2f(drops.at("uLean"), ahead, PULL * unit);
    // Drops in the air stay there when the page is measured again.
    bursts.set([...from, bursts[2]!, r * 0.34, ...to, bursts[6]!, r * 0.85]);
  };

  const reflections = async (): Promise<Record<Theme, Uint8Array>> => {
    const [dark, light] = await Promise.all([moonDisc(Date.now(), breathe), sunDisc(breathe)]);
    return (discs = { dark, light });
  };

  const build = async (): Promise<void> => {
    const [programs, { dark, light }] = await Promise.all([
      link(gl, [
        [GROUND_VERTEX, GROUND_FRAGMENT],
        [GLYPH_VERTEX, GLYPH_FRAGMENT],
        [FISH_VERTEX, GLYPH_FRAGMENT],
        [DROPS_VERTEX, GLYPH_FRAGMENT],
      ]),
      discs ?? reflections(),
    ]);
    if (signal.aborted) return;
    [ground, glyphs, fish, drops] = programs as [Program, Program, Program, Program];
    atlas = texture(0);
    cut = 0;
    skies = { dark: texture(1), light: texture(1) };
    paintSky(skies.dark, dark);
    paintSky(skies.light, light);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(gl.createVertexArray());
    measure();
    ready = true;
    // The first draw makes the browser finish the shaders, better before the water is in sight.
    leap = 0;
    draw(STILL_TIME);
    leap = -1;
  };

  const water = ({ use, at }: Program, time: number, scatter: number): void => {
    use();
    gl.uniform1f(at("uTime"), time);
    gl.uniform1f(at("uScatter"), scatter);
    gl.uniform4fv(at("uRing"), ringData);
  };

  const draw = (time: number): void => {
    if (!ready) return;
    ringData.fill(0);
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i]!;
      const t = ring.age / ring.life;
      ringData[i * 4] = ring.x;
      ringData[i * 4 + 1] = ring.y;
      ringData[i * 4 + 2] = 6 + ring.speed * ring.age;
      ringData[i * 4 + 3] = ring.strength * (1 - t) ** 1.6 * smoothstep(0, 0.12, ring.age);
    }
    const scatter = 1 - gathered;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    water(ground, time, scatter);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    water(glyphs, time, scatter);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, columns * rows);
    if (leap >= 0) {
      fish.use();
      gl.uniform1f(fish.at("uTime"), time);
      gl.uniform1f(fish.at("uNose"), leap * under);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, FISH[0] * FISH[1]);
    }
    if (leap >= 0 || spraying()) {
      water(drops, time, scatter);
      gl.uniform4fv(drops.at("uBurst"), bursts);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DROPS[0] + DROPS[1]);
    }
  };

  const ring = (x: number, y: number, strength: number, speed: number, life: number): void => {
    if (rings.length < RINGS)
      rings.push({ x, y, age: 0, life, speed: speed * mix(0.6, 1, unit), strength });
  };

  const spraying = (): boolean => bursts[2]! >= 0 || bursts[6]! >= 0;
  /** Throws up the drops where the salmon leaves the water (0) or goes back into it (1). */
  const splash = (which: 0 | 1): void => {
    const [x, y] = bursts.subarray(which * 4);
    bursts[which * 4 + 2] = 0;
    ring(x!, y!, which ? 1.25 : 0.5, which ? 190 : 110, which ? 2.6 : 1.6);
    if (which) ring(x!, y!, 0.8, 105, 2.2);
  };
  const jump = (): void => {
    if (leap >= 0 || spraying()) return;
    const salmon = document.querySelector("[data-salmon]")?.getBoundingClientRect();
    ahead = salmon && salmon.left + salmon.width / 2 > innerWidth / 2 ? -1 : 1;
    aim();
    leap = 0;
    splash(0);
  };

  /**
   * Whether what was drawn has come to the screen. Safari compiles the shaders of a new page in
   * another process and shows nothing meanwhile, though the page goes on: a leap would be missed.
   */
  let mark: WebGLSync | null = null;
  const inSight = (): boolean => {
    if (!mark) {
      mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      return !mark;
    }
    if (gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(mark);
    mark = null;
    return true;
  };

  const frame = (time: number, step: number): void => {
    const target = smoothstep(0, 1, 1 - (bottom - innerHeight - scrollY) / travel);
    gathered = damp(gathered, target, 6, step);
    const over = scrollY + BAR >= bottom - height + FADE;
    claimGround("sea", over ? PALETTE[resolveTheme()].ground : undefined);
    for (let i = rings.length - 1; i >= 0; i--) {
      const one = rings[i]!;
      one.age += step;
      if (one.age >= one.life) rings.splice(i, 1);
    }
    if (leap >= 0) {
      const before = leap * under;
      leap += step / LEAP_SECONDS;
      if (before < 1 && leap * under >= 1) splash(1);
      if (leap >= 1) leap = -1;
    }
    for (const age of [2, 6]) {
      if (bursts[age]! >= 0) bursts[age]! += step;
      if (bursts[age]! > SPRAY_SECONDS) bursts[age] = -1;
    }
    if (target < LEFT) rested = 0;
    else if (rested >= 0 && target > 0.98) {
      rested += step;
      if (rested > REST_SECONDS && inSight()) {
        rested = -1;
        jump();
      }
    }
    const busy =
      scrollY !== scrolled ||
      Math.abs(gathered - target) > 0.002 ||
      rings.length > 0 ||
      leap >= 0 ||
      spraying();
    scrolled = scrollY;
    if (due(time, step, busy)) draw(time);
  };

  const sync = (): void => {
    const moving = visible && !calm();
    if (moving) stop ??= onFrame(frame, 2);
    else {
      stop?.();
      stop = undefined;
      claimGround("sea", undefined);
      if (calm()) {
        gathered = 1;
        rings.length = 0;
        leap = bursts[2] = bursts[6] = -1;
        requestAnimationFrame(() => calm() && draw(STILL_TIME));
      }
    }
  };

  const come = (): void => {
    near = true;
    if (ready) reveal();
  };
  onSight(root, come, { margin: NEAR, signal });
  const lost = (): void => {
    ready = false;
    stop?.();
    life.abort();
    claimGround("sea", undefined);
    root.removeAttribute("data-live");
    onSight(root, () => void start(root), { margin: NEAR });
  };
  onLoss(canvas, lost);
  const reveal = (): void => {
    open();
    draw(calm() ? STILL_TIME : performance.now() / 1000);
    root.setAttribute("data-live", "");
  };
  await build();
  if (signal.aborted) return;
  if (near) reveal();

  const remeasure = (): void => {
    if (!ready) return;
    measure();
    if (stop) draw(performance.now() / 1000);
    else sync();
  };
  // The words too: a late font, another language or "copy" appearing moves them without
  // changing the footer.
  const sizes = new ResizeObserver(remeasure);
  const watch = (): void => {
    sizes.disconnect();
    for (const element of [foot, ...foot.querySelectorAll("[data-calm]")]) sizes.observe(element);
  };
  watch();
  document.addEventListener("languagechange", watch, { signal });
  // The footer keeps its size when something above it grows, but not its place.
  const above = new ResizeObserver(() => {
    bottom = scrollY + root.getBoundingClientRect().bottom;
  });
  above.observe(document.body);
  // Every other change of size reaches the footer.
  let ratio = devicePixelRatio;
  const resized = (): void => {
    if (ratio === devicePixelRatio) return;
    ratio = devicePixelRatio;
    remeasure();
  };
  addEventListener("resize", resized, { signal });
  void document.fonts.ready.then(remeasure);
  const sight = new IntersectionObserver((entries) => {
    visible = entries.at(-1)?.isIntersecting ?? false;
    sync();
  });
  sight.observe(root);
  signal.addEventListener("abort", () => {
    for (const observer of [sizes, above, sight]) observer.disconnect();
  });
  onCalm(sync, signal);
  const recolour = (): void => {
    const now = (): void => draw(performance.now() / 1000);
    if (!stop) {
      colours();
      sync();
    } else
      fadeOver([canvas], now, () => {
        colours();
        now();
      });
  };
  document.addEventListener("themechange", recolour, { signal });

  const place = (x: number, y: number): [number, number] => {
    const box = root.getBoundingClientRect();
    return [x - box.left, y - box.top];
  };
  let from: [number, number] | undefined;
  let when = 0;
  foot.addEventListener(
    "pointermove",
    (event) => {
      if (!stop) return;
      const at = place(event.clientX, event.clientY);
      from ??= at;
      const far = Math.hypot(at[0] - from[0], at[1] - from[1]);
      if (far < 26 || event.timeStamp - when < 110) return;
      ring(...at, clamp(far / 150, 0.22, 0.55), 88, 1.5);
      from = at;
      when = event.timeStamp;
    },
    { passive: true, signal },
  );
  const press = (event: PointerEvent): void => {
    if (!stop) return;
    from = place(event.clientX, event.clientY);
    ring(...from, 0.8, 130, 2.2);
  };
  foot.addEventListener("pointerdown", press, { signal });
  const copied = (event: Event): void => {
    if (!stop) return;
    const { x, y } = (event as CustomEvent<{ x: number; y: number }>).detail;
    rings.length = Math.min(rings.length, RINGS - 3);
    ring(...place(x, y), 1.5, 430, 3.2);
    jump();
  };
  document.addEventListener("mailcopied", copied, { signal });
}
