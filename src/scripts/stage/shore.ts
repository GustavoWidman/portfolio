/**
 * The edge between two grounds: a band where water of the next colour laps over the last
 * one. The water is a few lines of characters that follow the same swell at different
 * depths, close together at the edge and further apart below it. The bottom of the band is
 * always full, so what continues underneath can start on a straight line.
 *
 * Where each character goes is worked out here; WebGL draws them all at once, the salmon's
 * with them.
 */
import { monoReady, rgb, token } from "../art/ink";
import { link, onLoss, webgl } from "../art/link";
import { clamp } from "../clock";
import { light } from "../features/theme";
import { currentPage } from "../page";
import { MARK, MARKS } from "../river/fish";
import { GLYPHS as FISH } from "../river/glyphs";
import { onSight } from "../sight";
import type { Program } from "../art/link";
import type { Crossing } from "./crossing";

/** One glyph per slope, from falling to rising, twice: at the edge and below it. */
const GLYPHS = ["\\", "`", "~", "'", "/", "-", "=", "."] as const;
const [FALL, EASE, FLAT, LIFT, RISE, STILL, FAST, FOAM] = GLYPHS.keys() as unknown as number[];
/** Depth of each line under the edge, in line heights, and how strong it is. */
const LINES = [
  { depth: 0, ink: 1 },
  { depth: 0.62, ink: 0.8 },
  { depth: 1.4, ink: 0.62 },
  { depth: 2.35, ink: 0.46 },
  { depth: 3.5, ink: 0.3 },
  { depth: 4.8, ink: 0.18 },
] as const;

/** Where still water stands in the band, in lines from its top. */
const MIDDLE = 4.2;
/** Distance between two corners of the ground's edge. */
const CORNER = 12;
/** The slope at a character is taken between this far left and right of it. */
const REACH = 4;

/** The three waves of the swell, then the two of the breaks in a line: turn per pixel. */
const WAVES = [0.0052, 0.0147, 0.037, 0.012, 0.031] as const;
/** Sine and cosine of each wave where a character stands, and of the swell on both sides of it. */
const EACH = WAVES.length * 2 + 3 * 2 * 2;

/** Numbers per character: x, y, turn, scale; column of the sheet, row (water, fish, bold fish), strength. */
const FIELDS = 7;
/** The characters of the fish are cut this much larger than they are drawn, since they turn. */
const FINE = 2;

const HEAD = "#version 300 es\nprecision highp float;\n";
const PLACE = "gl_Position=vec4(p/uSize*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);";
const GROUND = [
  `${HEAD}layout(location=0) in vec3 P;uniform vec2 uSize;out float a;
void main(){vec2 p=P.xy;a=P.z;${PLACE}}`,
  `${HEAD}in float a;uniform vec3 uFill;out vec4 o;void main(){o=vec4(uFill*a,a);}`,
] as const;
const LETTERS = [
  `${HEAD}layout(location=1) in vec4 P;layout(location=2) in vec3 G;
uniform vec2 uSize,uSheet,uBox;out vec2 uv;flat out vec2 g;
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);bool fish=G.y>.5;float box=fish?uBox.y:uBox.x;
uv=(vec2(G.x*box,fish?uBox.x+(G.y-1.)*box:0.)+q*box)/uSheet;g=vec2(fish,G.z);
vec2 k=(q-.5)*box*P.w;float c=cos(P.z),s=sin(P.z);
vec2 p=P.xy+vec2(k.x*c-k.y*s,k.x*s+k.y*c);${PLACE}}`,
  `${HEAD}in vec2 uv;flat in vec2 g;uniform sampler2D uAtlas;uniform vec3 uInk,uSalmon;out vec4 o;
void main(){float a=texture(uAtlas,uv).a*g.y;o=vec4(mix(uInk,uSalmon,g.x)*a,a);}`,
] as const;

interface Graphics {
  gl: WebGL2RenderingContext;
  ground: Program;
  letters: Program;
  edge: WebGLVertexArrayObject;
  marks: WebGLVertexArrayObject;
  edgeData: WebGLBuffer;
  markData: WebGLBuffer;
  family: string;
}

export class Shore {
  /** Another one after its graphics were lost. */
  canvas: HTMLCanvasElement;
  readonly #signal = currentPage().signal;
  #graphics: Graphics | undefined;
  #seen = true;
  #time = 0;
  #width = 0;
  #cell = 9;
  #line = 18;
  #dpr = 1;
  #fill = "";
  #stroke = "";
  #salmon = "";
  /** The sheet of characters is of another size, or was cut in another colour. */
  #stale = true;
  #faded = false;
  #waves = new Float32Array(0);
  #edge = new Float32Array(0);
  #marks = new Float32Array(0);
  #count = 0;
  /** How high the swell runs: 1 in open water, less where it waits. */
  might = 1;
  /** Keeps the characters of the water off a name that lies in it: left, top, right, bottom. */
  readonly clear = new Float32Array(4);

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const signal = this.#signal;
    const sight = new IntersectionObserver(
      (entries) => {
        this.#seen = entries.at(-1)?.isIntersecting ?? true;
        this.draw(this.#time);
      },
      { rootMargin: "20% 0px" },
    );
    const watch = (): void => {
      sight.observe(this.canvas);
      onSight(this.canvas, () => void this.#open(), { margin: "150% 0px", signal });
      const lost = (blank: HTMLCanvasElement): void => {
        sight.disconnect();
        this.#graphics = undefined;
        this.canvas = blank;
        watch();
      };
      onLoss(this.canvas, lost, signal);
    };
    watch();
    signal.addEventListener(
      "abort",
      () => {
        sight.disconnect();
        this.#graphics?.gl.getExtension("WEBGL_lose_context")?.loseContext();
        this.#graphics = undefined;
      },
      { once: true },
    );
  }

  async #open(): Promise<void> {
    const { canvas } = this;
    const gl = webgl(canvas, { antialias: false });
    if (!gl) return;
    const [family, programs] = await Promise.all([monoReady(), link(gl, [GROUND, LETTERS])]);
    if (this.#signal.aborted) gl.getExtension("WEBGL_lose_context")?.loseContext();
    else if (canvas === this.canvas) this.#start(gl, programs as [Program, Program], family);
  }

  #start(gl: WebGL2RenderingContext, [ground, letters]: [Program, Program], family: string): void {
    const [edge, marks] = [gl.createVertexArray(), gl.createVertexArray()];
    const [edgeData, markData] = [gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(edge);
    gl.bindBuffer(gl.ARRAY_BUFFER, edgeData);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(marks);
    gl.bindBuffer(gl.ARRAY_BUFFER, markData);
    for (const [at, size, from] of [
      [1, 4, 0],
      [2, 3, 16],
    ] as const) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, FIELDS * 4, from);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.#graphics = { gl, ground, letters, edge, marks, edgeData, markData, family };
    this.#stale = true;
    this.draw(this.#time);
  }

  get height(): number {
    return this.#line * 11;
  }

  resize(width: number): void {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (width === this.#width && dpr === this.#dpr) return;
    const small = width < 720;
    this.#dpr = dpr;
    this.#cell = small ? 8 : 9.5;
    this.#line = small ? 14 : 18;
    this.#width = width;
    this.canvas.width = Math.ceil(width * this.#dpr);
    this.canvas.height = Math.ceil(this.height * this.#dpr);
    this.canvas.style.height = `${this.height}px`;
    this.#stale = true;

    const columns = Math.ceil(width / this.#cell) + 1;
    this.#waves = new Float32Array(columns * EACH);
    for (let c = 0, o = 0; c < columns; c++) {
      const x = c * this.#cell;
      WAVES.forEach((turn, i) => {
        for (const aside of i < 3 ? [0, REACH, -REACH] : [0]) {
          this.#waves[o++] = Math.sin((x + aside) * turn);
          this.#waves[o++] = Math.cos((x + aside) * turn);
        }
      });
    }
    this.#edge = new Float32Array((Math.floor(width / CORNER) + 2) * 4 * 3);
    this.#marks = new Float32Array((columns * (LINES.length + 1) + MARKS) * FIELDS);
  }

  /** The ground below the waves and the colour of the characters. */
  colours(fill: string, stroke: string): void {
    this.#faded ||= stroke !== this.#stroke;
    this.#fill = fill;
    this.#stroke = stroke;
    this.#salmon = token("--salmon");
  }

  /** Sides of the boxes the characters of the water and of the fish are cut in. */
  get #box(): number {
    return Math.round(this.#line * 1.4 * this.#dpr);
  }

  /**
   * Cuts the characters in their own colours, since the browser draws dark text heavier than
   * light. Not while the theme changes: the shader has the colours as they are now.
   */
  #cut({ gl, letters, family }: Graphics, font: number): void {
    const dpr = this.#dpr;
    const box = this.#box;
    const fine = Math.ceil(font * 1.5 * dpr * FINE);
    const sheet = document.createElement("canvas");
    sheet.width = Math.max(box, fine) * GLYPHS.length;
    sheet.height = box + 2 * fine;
    const ink = sheet.getContext("2d")!;
    ink.textAlign = "center";
    ink.textBaseline = "middle";
    ink.font = `400 ${this.#cell * dpr * 1.66}px ${family}`;
    ink.fillStyle = this.#stroke;
    GLYPHS.forEach((glyph, i) => ink.fillText(glyph, (i + 0.5) * box, box / 2));
    ink.fillStyle = this.#salmon;
    [400, 700].forEach((weight, row) => {
      FISH.forEach(({ char, size }, i) => {
        ink.font = `${weight} ${font * size * dpr * FINE}px ${family}`;
        ink.fillText(char, (i + 0.5) * fine, box + (row + 0.5) * fine);
      });
    });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
    letters.use();
    gl.uniform2f(letters.at("uSheet"), sheet.width, sheet.height);
    gl.uniform2f(letters.at("uBox"), box, fine);
    this.#stale = this.#faded = false;
  }

  /** Height of the swell at `x`, in lines. */
  #swell(x: number, time: number, depth: number): number {
    const calm = 1 - depth * 0.09;
    return (
      this.might *
      (1.7 * calm * Math.sin(x * WAVES[0] + time * 0.5 + depth * 0.22) +
        0.95 * calm * Math.sin(x * WAVES[1] - time * 0.8 + 1.7 + depth * 0.5) +
        0.42 * Math.sin(x * WAVES[2] + time * 1.5 + depth * 1.3))
    );
  }

  #cleared(x: number, y: number): boolean {
    const { clear } = this;
    return x > clear[0]! && x < clear[2]! && y > clear[1]! && y < clear[3]!;
  }

  /** Where still water stands, from the top of the canvas. */
  get level(): number {
    return MIDDLE * this.#line;
  }

  /** The surface of the water at `x`, `depth` lines down, from the top of the canvas. */
  surface(x: number, time: number, depth: number, might = 1): number {
    return (MIDDLE + depth + this.#swell(x, time, depth) * might) * this.#line;
  }

  /** Draws the shore, with `salmon` crossing it. */
  draw(time: number, salmon?: Crossing): void {
    // One that stands in the page is only worth drawing on screen; the salmon's moves over it.
    this.#time = time;
    if (!this.#graphics || !this.#width || !this.#stroke || !(salmon || this.#seen)) return;
    const { gl, ground, letters, edge, marks, edgeData, markData } = this.#graphics;
    if (this.#stale || (this.#faded && !light.left))
      this.#cut(this.#graphics, salmon?.font ?? this.#cell * 1.66);
    const { width, height } = this.canvas;

    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const corners = this.#shape(time);
    ground.use();
    gl.uniform2f(ground.at("uSize"), width, height);
    gl.uniform3fv(ground.at("uFill"), rgb(this.#fill));
    gl.bindVertexArray(edge);
    gl.bindBuffer(gl.ARRAY_BUFFER, edgeData);
    gl.bufferData(gl.ARRAY_BUFFER, this.#edge, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, corners * 2);
    gl.drawArrays(gl.TRIANGLE_STRIP, corners * 2, corners * 2);

    this.#count = 0;
    this.#lines(time, salmon);
    this.#foam(time);
    if (salmon) this.#fish(salmon);
    letters.use();
    gl.uniform2f(letters.at("uSize"), width, height);
    gl.uniform3fv(letters.at("uInk"), rgb(this.#stroke));
    gl.uniform3fv(letters.at("uSalmon"), rgb(this.#salmon));
    gl.bindVertexArray(marks);
    gl.bindBuffer(gl.ARRAY_BUFFER, markData);
    gl.bufferData(gl.ARRAY_BUFFER, this.#marks, gl.DYNAMIC_DRAW, 0, this.#count * FIELDS);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.#count);
  }

  /** The ground: a strip one pixel high along its edge, soft like any other edge, and all below. */
  #shape(time: number): number {
    const out = this.#edge;
    const dpr = this.#dpr;
    const corners = out.length / 12;
    const { height } = this.canvas;
    let before = this.surface(-CORNER, time, 0);
    let here = this.surface(0, time, 0);
    for (let i = 0; i < corners; i++) {
      const after = this.surface((i + 1) * CORNER, time, 0);
      const soft = 0.5 * Math.hypot(1, (after - before) / (2 * CORNER));
      const x = i * CORNER * dpr;
      const y = here * dpr;
      const o = i * 6;
      const below = corners * 6 + o;
      out[o] = out[o + 3] = out[below] = out[below + 3] = x;
      out[o + 1] = y - soft;
      out[o + 2] = 0;
      out[o + 4] = out[below + 1] = y + soft;
      out[o + 5] = out[below + 2] = out[below + 5] = 1;
      out[below + 4] = height;
      before = here;
      here = after;
    }
    return corners;
  }

  #put(x: number, y: number, turn: number, scale: number, glyph: number, row: number, ink: number) {
    const out = this.#marks;
    const o = this.#count * FIELDS;
    if (o + FIELDS > out.length) return;
    out[o] = x;
    out[o + 1] = y;
    out[o + 2] = turn;
    out[o + 3] = scale;
    out[o + 4] = glyph;
    out[o + 5] = row;
    out[o + 6] = ink;
    this.#count++;
  }

  #lines(time: number, salmon?: Crossing): void {
    const dpr = this.#dpr;
    const line = this.#line;
    const waves = this.#waves;
    const columns = waves.length / EACH;
    for (let k = 0; k < LINES.length; k++) {
      const { depth, ink: strength } = LINES[k]!;
      // `sin(x + phase)` taken apart: what belongs to the column is known, the rest is per line.
      const { might } = this;
      const calm = (1 - depth * 0.09) * might;
      const p = time * 0.5 + depth * 0.22;
      const q = 1.7 - time * 0.8 + depth * 0.5;
      const r = time * 1.5 + depth * 1.3;
      const [p0, p1] = [1.7 * calm * Math.cos(p), 1.7 * calm * Math.sin(p)];
      const [q0, q1] = [0.95 * calm * Math.cos(q), 0.95 * calm * Math.sin(q)];
      const [r0, r1] = [0.42 * might * Math.cos(r), 0.42 * might * Math.sin(r)];
      const swell = (o: number): number =>
        waves[o]! * p0 +
        waves[o + 1]! * p1 +
        waves[o + 6]! * q0 +
        waves[o + 7]! * q1 +
        waves[o + 12]! * r0 +
        waves[o + 13]! * r1;
      const u = k * 2.4 - time * (0.5 + k * 0.07);
      const v = time * 0.35 + k * 1.1;
      const [u0, u1, v0, v1] = [Math.cos(u), Math.sin(u), Math.cos(v) * 0.6, Math.sin(v) * 0.6];
      for (let c = 0; c < columns; c++) {
        const o = c * EACH;
        // Each line breaks where the water is slow, and the breaks drift with the current.
        const run =
          waves[o + 18]! * u0 + waves[o + 19]! * u1 + waves[o + 20]! * v0 + waves[o + 21]! * v1;
        const alpha = strength * (k === 0 ? 1 : clamp(run * 1.4 + 0.55 - k * 0.12));
        if (alpha < 0.05) continue;
        const x = c * this.#cell;
        const y = (MIDDLE + depth + swell(o)) * line;
        if (salmon?.covers(x, y) || this.#cleared(x, y)) continue;
        const slope = ((swell(o + 2) - swell(o + 4)) * line) / (2 * REACH);
        const glyph =
          slope > 0.42
            ? FALL!
            : slope < -0.42
              ? RISE!
              : slope > 0.2
                ? EASE!
                : slope < -0.2
                  ? LIFT!
                  : k === 0
                    ? FLAT!
                    : run > 1.1
                      ? FAST!
                      : STILL!;
        this.#put(x * dpr, y * dpr, 0, 1, glyph, 0, alpha);
      }
    }
  }

  /** A little foam over the crests. */
  #foam(time: number): void {
    const dpr = this.#dpr;
    const columns = Math.ceil(this.#width / this.#cell);
    for (let c = 0; c < columns; c += 3) {
      const beat = Math.sin(c * 91.7) * 0.5 + 0.5;
      if (beat < 0.55) continue;
      const x = c * this.#cell;
      const age = (time * (0.16 + beat * 0.1) + beat * 7) % 1;
      const rise = age * (0.8 + beat) * this.#line * dpr + this.#box * 0.22;
      const y = this.surface(x, time, 0) * dpr - rise;
      this.#put(x * dpr, y, 0, 1, FOAM!, 0, 0.75 * Math.sin(age * Math.PI));
    }
  }

  #fish(salmon: Crossing): void {
    const dpr = this.#dpr;
    const { marks } = salmon;
    const count = salmon.paint();
    for (let o = 0; o < count * MARK; o += MARK) {
      const glyph = marks[o + 3]!;
      const turn = marks[o + 2]! - FISH[glyph]!.angle;
      const upright = turn - Math.PI * Math.round(turn / Math.PI);
      const scale = marks[o + 6]! / FINE;
      const row = marks[o + 5]! > 0.5 ? 2 : 1;
      this.#put(marks[o]! * dpr, marks[o + 1]! * dpr, upright, scale, glyph, row, marks[o + 4]!);
    }
  }
}
