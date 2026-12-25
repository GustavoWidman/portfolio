/**
 * The sea at the end of the home page: tonight's moon, or the sun in the light theme, lying
 * on the swell. The scroll gathers it: scattered over the water while the visitor arrives,
 * whole when the page rests at its end. A pointer leaves rings, and copying the address
 * sends one across the reflection with a salmon after it.
 */
import { monoReady, rgb } from "../art/ink";
import { clamp, damp, mix, onFrame, smoothstep } from "../clock";
import { resolveTheme } from "../features/theme";
import { claimGround } from "../ground";
import { calm, onCalm } from "../motion";
import { cell as cellFor, inks, NARROW } from "../river/look";
import { DISC, moonDisc, sunDisc } from "./moon";
import {
  CLEAR,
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
const LEAP_SECONDS = 1.9;
const MAX_PIXELS = 5.2e6;
/** Middle of the bar at the top, and how much of the sea's top edge is still river. */
const BAR = 28;
const FADE = 120;

interface Ring {
  x: number;
  y: number;
  age: number;
  life: number;
  speed: number;
  strength: number;
}

interface Program {
  program: WebGLProgram;
  at: Record<string, WebGLUniformLocation>;
}

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const logs = gl.getAttachedShaders(program)?.map((shader) => gl.getShaderInfoLog(shader));
    throw new Error(`sea: ${logs?.join("\n") || gl.getProgramInfoLog(program)}`);
  }
  const at: Program["at"] = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const name = gl.getActiveUniform(program, i)!.name.replace("[0]", "");
    at[name] = gl.getUniformLocation(program, name)!;
  }
  return { program, at };
}

export async function start(root: HTMLElement): Promise<void> {
  const foot = root.parentElement!;
  const canvas = root.querySelector("canvas")!;
  const family = await monoReady();
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
  });
  if (!context) return;
  const gl = context;

  let ground: Program;
  let glyphs: Program;
  let fish: Program;
  let atlas: WebGLTexture;
  let sky: WebGLTexture;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let unit = 1;
  let font = 15;
  let cell = 9;
  let line = 18;
  let columns = 0;
  let rows = 0;
  /** Scroll position where the reflection is whole, and the distance it needs. */
  let end = 0;
  let travel = 1;
  let disc = { x: 0, y: 0, r: 100 };
  let gathered = 0;
  let leap = -1;
  let visible = false;
  let stop: (() => void) | undefined;
  const rings: Ring[] = [];
  const ringData = new Float32Array(RINGS * 4);
  const clearData = new Float32Array(CLEAR * 4);

  const each = (run: (at: Program["at"]) => void): void => {
    for (const { program, at } of [ground, glyphs, fish]) {
      gl.useProgram(program);
      run(at);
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
    const set = (at: WebGLUniformLocation | undefined, color: Color): void => {
      if (at) gl.uniform3f(at, ...color);
    };
    each((at) => {
      set(at.uGround, rgb(own.ground));
      set(at.uDeep, rgb(own.deep));
      set(at.uGlint, rgb(own.glint));
      set(at.uEmber, rgb(own.ember));
      set(at.uWashed, rgb(own.washed));
      set(at.uLine, deep);
      set(at.uFaint, pale);
      set(at.uSalmon, salmon);
      if (at.uWash) gl.uniform1f(at.uWash, own.wash);
    });
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, sky);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    const data = theme === "dark" ? moonDisc(Date.now()) : sunDisc();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, DISC, DISC, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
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
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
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
    const screen = Math.min(innerHeight, foot.offsetHeight);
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
    end = scrollY + box.bottom - innerHeight;
    travel = screen * 0.92;

    gl.viewport(0, 0, canvas.width, canvas.height);
    drawAtlas();
    each((at) => {
      gl.uniform2f(at.uSize!, width, height);
      if (at.uUnit) gl.uniform1f(at.uUnit, unit);
      if (at.uFade)
        gl.uniform1f(
          at.uFade,
          parseFloat(getComputedStyle(root).getPropertyValue("--mouth")) || 200,
        );
      if (at.uDpr) gl.uniform1f(at.uDpr, dpr);
      if (at.uDisc) gl.uniform4f(at.uDisc, disc.x, disc.y, disc.r, PALETTE[resolveTheme()].stretch);
      if (at.uClear) gl.uniform4fv(at.uClear, clearData);
      if (at.uCell) gl.uniform2f(at.uCell, cell, line);
      if (at.uCols) gl.uniform1i(at.uCols, columns);
      if (at.uSky) gl.uniform1i(at.uSky, 1);
      if (at.uAtlas) gl.uniform1i(at.uAtlas, 0);
      if (at.uCount) gl.uniform1f(at.uCount, WATER_GLYPHS.length + LIGHT_GLYPHS.length);
    });
    gl.useProgram(glyphs.program);
    gl.uniform1f(glyphs.at.uBox!, font * 1.24);
    gl.useProgram(fish.program);
    const length = Math.max(110, disc.r * 0.82);
    gl.uniform1f(fish.at.uBox!, Math.max(11, length * 0.075));
    gl.uniform1f(fish.at.uLength!, length);
    gl.uniform2f(fish.at.uFrom!, disc.x - disc.r * 1.5, disc.y + disc.r * 0.95);
    gl.uniform2f(fish.at.uBend!, disc.x - disc.r * 0.1, disc.y + disc.r * 0.35);
    gl.uniform2f(fish.at.uTo!, disc.x + disc.r * 1.02, disc.y - disc.r * 0.86);
  };

  const build = (): void => {
    ground = link(gl, GROUND_VERTEX, GROUND_FRAGMENT);
    glyphs = link(gl, GLYPH_VERTEX, GLYPH_FRAGMENT);
    fish = link(gl, FISH_VERTEX, GLYPH_FRAGMENT);
    atlas = texture(0);
    sky = texture(1);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(gl.createVertexArray());
    measure();
    colours();
  };

  const draw = (time: number): void => {
    ringData.fill(0);
    rings.forEach((ring, i) => {
      const t = ring.age / ring.life;
      const strength = ring.strength * (1 - t) ** 1.6 * smoothstep(0, 0.12, ring.age);
      ringData.set([ring.x, ring.y, 6 + ring.speed * ring.age, strength], i * 4);
    });
    const scatter = 1 - gathered;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const { program, at } of [ground, glyphs]) {
      gl.useProgram(program);
      gl.uniform1f(at.uTime!, time);
      gl.uniform1f(at.uScatter!, scatter);
      gl.uniform4fv(at.uRing!, ringData);
      if (program === ground.program) gl.drawArrays(gl.TRIANGLES, 0, 3);
      else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, columns * rows);
    }
    if (leap >= 0) {
      gl.useProgram(fish.program);
      gl.uniform1f(fish.at.uTime!, time);
      gl.uniform1f(fish.at.uLeap!, leap);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, FISH[0] * FISH[1]);
    }
  };

  const ring = (x: number, y: number, strength: number, speed: number, life: number): void => {
    if (rings.length < RINGS)
      rings.push({ x, y, age: 0, life, speed: speed * mix(0.6, 1, unit), strength });
  };

  const frame = (time: number, step: number): void => {
    const target = smoothstep(0, 1, 1 - (end - scrollY) / travel);
    gathered = damp(gathered, target, 6, step);
    const under = scrollY + BAR >= end + innerHeight - height + FADE;
    claimGround("sea", under ? PALETTE[resolveTheme()].ground : undefined);
    for (let i = rings.length - 1; i >= 0; i--) {
      const one = rings[i]!;
      one.age += step;
      if (one.age >= one.life) rings.splice(i, 1);
    }
    if (leap >= 0) {
      const before = leap;
      leap += step / LEAP_SECONDS;
      // It leaves the water at the near edge of the light and returns at the far one.
      if (before < 0.22 && leap >= 0.22)
        ring(disc.x - disc.r * 0.95, disc.y + disc.r * 0.66, 0.6, 120, 1.8);
      if (before < 0.8 && leap >= 0.8)
        ring(disc.x + disc.r * 0.6, disc.y - disc.r * 0.4, 0.8, 150, 2.2);
      if (leap >= 1) leap = -1;
    }
    draw(time);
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
        leap = -1;
        requestAnimationFrame(() => calm() && draw(STILL_TIME));
      }
    }
  };

  build();
  root.setAttribute("data-live", "");

  const remeasure = (): void => {
    if (gl.isContextLost()) return;
    measure();
    if (stop) draw(performance.now() / 1000);
    else sync();
  };
  // The words too: a late font or "copy" appearing moves them without changing the footer.
  const sizes = new ResizeObserver(remeasure);
  for (const element of [foot, ...foot.querySelectorAll("[data-calm]")]) sizes.observe(element);
  // The footer keeps its size when something above it grows, but not its place.
  new ResizeObserver(() => {
    end = scrollY + root.getBoundingClientRect().bottom - innerHeight;
  }).observe(document.body);
  addEventListener("resize", remeasure);
  void document.fonts.ready.then(remeasure);
  new IntersectionObserver((entries) => {
    visible = entries.at(-1)?.isIntersecting ?? false;
    sync();
  }).observe(root);
  onCalm(sync);
  document.addEventListener("themechange", () => {
    if (gl.isContextLost()) return;
    measure();
    colours();
    if (stop) draw(performance.now() / 1000);
    else sync();
  });
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => {
    build();
    sync();
  });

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
    { passive: true },
  );
  foot.addEventListener("pointerdown", (event) => {
    if (!stop) return;
    from = place(event.clientX, event.clientY);
    ring(...from, 0.8, 130, 2.2);
  });
  document.addEventListener("mailcopied", (event) => {
    if (!stop) return;
    const { x, y } = (event as CustomEvent<{ x: number; y: number }>).detail;
    rings.length = Math.min(rings.length, RINGS - 3);
    ring(...place(x, y), 1.5, 430, 3.2);
    if (leap < 0) leap = 0;
  });
}
