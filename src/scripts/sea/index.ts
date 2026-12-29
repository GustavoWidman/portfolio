/**
 * The sea at the end of a page: tonight's moon, or the sun in the light theme, lying
 * on the swell. The scroll gathers it: scattered over the water while the visitor arrives,
 * whole when the page rests at its end. The salmon that has come down the river with the visitor
 * swims on into it (`river/voyage.ts`); here are the water that parts round it, and the drops
 * where it goes under and comes up. A pointer leaves rings, and copying the address sends one
 * across the water.
 *
 * It is made while the page is idle, on a canvas of a few pixels that takes its full size
 * when the water is a screen away. Nobody may look at it for a long time, so it is the first to
 * lose its graphics when the page asks for too many: it then starts over, on another canvas,
 * once the visitor comes near.
 */
import { blend, css, monoReady, rgb } from "../art/ink";
import { link, onLoss, webgl } from "../art/link";
import { pace } from "../art/pace";
import { clamp, damp, mix, onFrame, smoothstep } from "../clock";
import { light } from "../features/theme";
import { claimGround } from "../ground";
import { calm, onCalm } from "../motion";
import { cell as cellFor, inks, NARROW } from "../river/look";
import { tide } from "../river/tide";
import { onSight } from "../sight";
import { breather, idler } from "../spare";
import { lightOf } from "./light";
import { DISC, moonDisc, sunDisc } from "./moon";
import {
  CLEAR,
  DROPS,
  DROPS_VERTEX,
  GLYPH_FRAGMENT,
  GLYPH_VERTEX,
  GROUND_FRAGMENT,
  GROUND_VERTEX,
  LIGHT_GLYPHS,
  RINGS,
  WATER_GLYPHS,
} from "./water";
import type { Colour } from "../art/ink";
import type { Program } from "../art/link";
import type { Sea } from "../river/tide";
import type { Theme } from "../features/theme";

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
type Shade = "ground" | "deep" | "glint" | "ember" | "washed";
/** The texture units of the sun and the moon. */
const SKIES = { light: 1, dark: 2 };
/** The moment shown while motion is off. */
const STILL_TIME = 41.5;
/** What pulls the drops down, in pixels. */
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
  let drops: Program;
  let atlas: WebGLTexture;
  /** Size of the characters on the atlas, in device pixels. */
  let cut = 0;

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
  /** The drops where the salmon goes under, and where it comes up: place, seconds since (-1 before), and height. */
  const bursts = new Float32Array(DROPS.length * 4).fill(-1);
  /** The way the salmon goes: right (1) or left (-1). */
  let lean = 1;

  const each = (run: (at: Program["at"]) => void): void => {
    for (const program of [ground, glyphs, drops]) {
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

  /** A colour of the water or of the light on it, as it is now. */
  const own = (name: Shade): Colour =>
    blend(rgb(PALETTE.light[name]), rgb(PALETTE.dark[name]), light.night);

  /** The colours at the top of the water and at its end. */
  const ends = (): [string, string] => [css(own("ground")), css(own("deep"))];
  let grounds = ends();

  const colours = (): void => {
    const { deep, pale } = inks();
    const { night } = light;
    const wash = mix(PALETTE.light.wash, PALETTE.dark.wash, night);
    const stretch = mix(PALETTE.light.stretch, PALETTE.dark.stretch, night);
    // A program ignores the colours it has no place for.
    const set = (at: WebGLUniformLocation | null, color: Colour): void => gl.uniform3fv(at, color);
    each((at) => {
      set(at("uGround"), own("ground"));
      set(at("uDeep"), own("deep"));
      set(at("uGlint"), own("glint"));
      set(at("uEmber"), own("ember"));
      set(at("uWashed"), own("washed"));
      set(at("uLine"), deep);
      set(at("uFaint"), pale);
      gl.uniform1f(at("uWash"), wash);
      gl.uniform4f(at("uDisc"), disc.x, disc.y, disc.r, stretch);
      gl.uniform1f(at("uNight"), night);
    });
    grounds = ends();
  };

  const paintSky = (unitIndex: number, data: Uint8Array): void => {
    texture(unitIndex);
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
    // Not `innerHeight`, which changes as a phone's browser folds its bars.
    const screen = Math.min(
      parseFloat(getComputedStyle(foot).minHeight) || innerHeight,
      foot.offsetHeight,
    );
    const { x, y, r } = lightOf(foot);
    disc = { x, y: y + height - foot.offsetHeight, r };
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
      gl.uniform1i(at("uDay"), SKIES.light);
      gl.uniform1i(at("uDark"), SKIES.dark);
      gl.uniform1i(at("uAtlas"), 0);
      gl.uniform1f(at("uCount"), WATER_GLYPHS.length + LIGHT_GLYPHS.length);
    });
    glyphs.use();
    gl.uniform1f(glyphs.at("uBox"), font * 1.24);
    drops.use();
    gl.uniform1f(drops.at("uBox"), font * 1.24);
    colours();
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
        [DROPS_VERTEX, GLYPH_FRAGMENT],
      ]),
      discs ?? reflections(),
    ]);
    if (signal.aborted) return;
    [ground, glyphs, drops] = programs as [Program, Program, Program];
    atlas = texture(0);
    cut = 0;
    paintSky(SKIES.dark, dark);
    paintSky(SKIES.light, light);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(gl.createVertexArray());
    measure();
    ready = true;
    // The first draw makes the browser finish the shaders, better before the water is in sight.
    bursts[2] = 0;
    draw(STILL_TIME);
    bursts[2] = -1;
  };

  const water = ({ use, at }: Program, time: number, scatter: number): void => {
    use();
    gl.uniform1f(at("uTime"), time);
    gl.uniform1f(at("uScatter"), scatter);
    gl.uniform4fv(at("uRing"), ringData);
    // The body is told on the page; this water begins `height` above the end of it.
    const { guest } = tide;
    gl.uniform1f(at("uTop"), bottom - height);
    gl.uniform1f(at("uGuest"), guest?.light ?? 0);
    if (!guest) return;
    gl.uniform4fv(at("uSeg"), guest.segments);
    gl.uniform2fv(at("uRad"), guest.radii);
    gl.uniform4fv(at("uBody"), guest.box);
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
    if (spraying()) {
      water(drops, time, scatter);
      gl.uniform2f(drops.at("uLean"), lean, PULL * unit);
      gl.uniform4fv(drops.at("uBurst"), bursts);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, DROPS[0] + DROPS[1]);
    }
  };

  const ring = (x: number, y: number, strength: number, speed: number, life: number): void => {
    if (rings.length < RINGS)
      rings.push({ x, y, age: 0, life, speed: speed * mix(0.6, 1, unit), strength });
  };

  const spraying = (): boolean => bursts[2]! >= 0 || bursts[6]! >= 0;
  /** Throws up the drops where the salmon goes under, or comes up. */
  const splash: Sea["splash"] = (which, x, top, way) => {
    const y = top - bottom + height;
    const up = which === "out";
    bursts.set([x, y, 0, disc.r * (up ? 0.4 : 0.2)], up ? 4 : 0);
    lean = way;
    ring(x, y, up ? 0.95 : 0.55, up ? 150 : 110, up ? 2.2 : 1.6);
  };

  /**
   * Whether what was drawn has come to the screen. Safari compiles the shaders of a new page in
   * another process and shows nothing meanwhile, though the page goes on: the salmon would swim
   * over nothing.
   */
  let mark: WebGLSync | null = null;
  let shown = false;
  const inSight = (): boolean => {
    if (shown) return true;
    if (!mark) {
      mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      return !mark;
    }
    if (gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED) return false;
    gl.deleteSync(mark);
    mark = null;
    return (shown = true);
  };
  tide.sea = { ready: () => stop !== undefined && inSight(), splash };

  /**
   * What a browser shows below the end of the page, behind its own bars or as it is pulled up, is
   * the colour the water goes down into.
   */
  const claim = (): void => {
    const [top, deep] = grounds;
    const over = scrollY + BAR >= bottom - height + FADE;
    claimGround("sea", over ? top : undefined, deep);
  };
  addEventListener("scroll", () => ready && calm() && claim(), { passive: true, signal });

  const frame = (time: number, step: number): void => {
    const target = smoothstep(0, 1, 1 - (bottom - innerHeight - scrollY) / travel);
    gathered = damp(gathered, target, 6, step);
    claim();
    for (let i = rings.length - 1; i >= 0; i--) {
      const one = rings[i]!;
      one.age += step;
      if (one.age >= one.life) rings.splice(i, 1);
    }
    for (const age of [2, 6]) {
      if (bursts[age]! >= 0) bursts[age]! += step;
      if (bursts[age]! > SPRAY_SECONDS) bursts[age] = -1;
    }
    const busy =
      scrollY !== scrolled || Math.abs(gathered - target) > 0.002 || rings.length > 0 || spraying();
    scrolled = scrollY;
    if (due(time, step, busy)) draw(time);
  };

  const sync = (): void => {
    const moving = visible && !calm();
    if (moving) stop ??= onFrame(frame, 4);
    else {
      stop?.();
      stop = undefined;
      claimGround("sea", undefined);
      if (calm()) {
        claim();
        gathered = 1;
        rings.length = 0;
        bursts[2] = bursts[6] = -1;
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
    tide.sea = undefined;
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
    if (!ready) return;
    colours();
    if (!stop) sync();
  };
  document.addEventListener("light", recolour, { signal });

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
  };
  document.addEventListener("mailcopied", copied, { signal });
}
