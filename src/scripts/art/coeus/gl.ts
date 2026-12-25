import { mix } from "../../clock";
import { calm } from "../../motion";
import { rgb, token } from "../ink";
import { webgl } from "../link";
import type { Program, Source } from "../link";

/** WebGL shared by the fleet and the moons: the sheet of characters, and strings of them. */

export function context(canvas: HTMLCanvasElement): WebGL2RenderingContext {
  const gl = webgl(canvas, {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
  });
  if (!gl) throw new Error("no webgl2");
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  return gl;
}

const HEAD = "#version 300 es\nprecision highp float;precision highp int;\n";
export const source = (vertex: string, fragment: string): Source => [
  HEAD + vertex,
  HEAD + fragment,
];

export type Colour = readonly number[];

export const blend = (a: Colour, b: Colour, t: number): Colour => a.map((x, i) => mix(x, b[i]!, t));

/** The colours of the page both pictures are mixed from, as they apply at `root`. */
export function inks(
  root: HTMLElement,
): Record<"ground" | "light" | "ink" | "mid" | "hot" | "fg", Colour> {
  const of = (name: string): Colour => rgb(token(name, root));
  return {
    ground: of("--tint"),
    light: of("--bg-sheet"),
    ink: of("--water"),
    mid: of("--water-2"),
    hot: of("--salmon"),
    fg: of("--fg"),
  };
}

const WIDE = 48;
const TALL = 80;
/** Twelve characters from empty to dense, by the ink each one has in bold Commit Mono. */
export const RAMP = Float32Array.from(" .':=+*oo##@", (character) => character.charCodeAt(0));

let letters: HTMLCanvasElement | undefined;

/** Printable ASCII, sixteen characters in a row. */
function draw(family: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = WIDE * 16;
  canvas.height = TALL * 6;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff";
  pen.font = `700 74px ${family}`;
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  for (let i = 1; i < 95; i++)
    pen.fillText(
      String.fromCharCode(32 + i),
      ((i % 16) + 0.5) * WIDE,
      (Math.floor(i / 16) + 0.52) * TALL,
    );
  return canvas;
}

/** Puts the sheet of characters into a texture bound to unit 0. */
export function sheet(gl: WebGL2RenderingContext, family: string): void {
  letters ??= draw(family);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, letters);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
}

/**
 * `glyph(code, p, dx, dy)`: how much ink character `code` has at `p` (0 to 1, y up) of its
 * cell. The derivatives are those of the unbroken cell coordinate, so cell edges stay clean.
 */
export const GLYPH = `
uniform sampler2D atlas;uniform float ramp[12];
float glyph(float code,vec2 p,vec2 dx,vec2 dy){
  code-=32.;vec2 k=vec2(.0625,-1./6.),c=vec2(mod(code,16.),floor(code/16.)+1.);
  return textureGrad(atlas,c*abs(k)+clamp(p,.02,.98)*k,dx*k*.7,dy*k*.7).a;
}
float dense(float x){return ramp[int(clamp(floor(x*11.+.5),0.,11.))];}
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
`;

/** Attributes of `sizes` floats each, one step per instance, from location 1 on. */
export function instances(
  gl: WebGL2RenderingContext,
  quad: WebGLBuffer,
  sizes: readonly number[],
): { vao: WebGLVertexArrayObject; buffer: WebGLBuffer } {
  const vao = gl.createVertexArray();
  const buffer = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  const stride = sizes.reduce((a, b) => a + b, 0) * 4;
  let offset = 0;
  sizes.forEach((size, i) => {
    gl.enableVertexAttribArray(i + 1);
    gl.vertexAttribPointer(i + 1, size, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(i + 1, 1);
    offset += size * 4;
  });
  return { vao, buffer };
}

/** The unit square every instance is made of. */
export function square(gl: WebGL2RenderingContext): WebGLBuffer {
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  return quad;
}

const EACH = 7;

export const THREADS = source(
  `layout(location=0) in vec2 q;layout(location=1) in vec4 P;layout(location=2) in vec3 G;
uniform vec2 size;out vec2 uv;flat out vec3 g;
void main(){vec2 k=(q-.5)*vec2(P.w*.6,P.w);float c=cos(P.z),s=sin(P.z);
vec2 p=P.xy+vec2(k.x*c+k.y*s,k.x*s-k.y*c);uv=q;g=G;
gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);}`,
  `in vec2 uv;flat in vec3 g;uniform vec3 ink,hot;out vec4 o;${GLYPH}
void main(){float a=glyph(g.x,uv,dFdx(uv),dFdy(uv))*g.y;o=vec4(mix(ink,hot,g.z)*a,a);}`,
);

/** Characters set one by one in CSS pixels, refilled every frame. */
export class Threads {
  private readonly data: Float32Array;
  private readonly vao: WebGLVertexArrayObject;
  private readonly buffer: WebGLBuffer;
  private count = 0;

  /** `shader` is `THREADS`, linked. */
  constructor(
    private readonly gl: WebGL2RenderingContext,
    private readonly shader: Program,
    quad: WebGLBuffer,
    private readonly most: number,
  ) {
    this.data = new Float32Array(most * EACH);
    ({ vao: this.vao, buffer: this.buffer } = instances(gl, quad, [4, 3]));
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    shader.use();
    gl.uniform1fv(shader.at("ramp"), RAMP);
  }

  colours(ink: readonly number[], hot: readonly number[]): void {
    this.shader.use();
    this.gl.uniform3fv(this.shader.at("ink"), ink);
    this.gl.uniform3fv(this.shader.at("hot"), hot);
  }

  resize(width: number, height: number): void {
    this.shader.use();
    this.gl.uniform2f(this.shader.at("size"), width, height);
  }

  /** `angle` in radians, clockwise; `hot` goes from ink to salmon. */
  add(
    x: number,
    y: number,
    angle: number,
    size: number,
    code: number,
    alpha: number,
    hot: number,
  ): void {
    if (this.count >= this.most || alpha < 0.01) return;
    const at = this.count++ * EACH;
    const { data } = this;
    data[at] = x;
    data[at + 1] = y;
    data[at + 2] = angle;
    data[at + 3] = size;
    data[at + 4] = code;
    data[at + 5] = alpha;
    data[at + 6] = hot;
  }

  /** Draws what was added since the last call. */
  draw(): void {
    const { gl, count } = this;
    this.count = 0;
    if (!count) return;
    this.shader.use();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, count * EACH);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }
}

/** Tells a screen reader the latest line, at most one every three seconds, until `signal`. */
export function speaker(status: HTMLElement, signal: AbortSignal): (line: string) => void {
  let timer = 0;
  let last = -Infinity;
  signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  return (line) => {
    clearTimeout(timer);
    timer = window.setTimeout(
      () => {
        last = performance.now();
        status.textContent = line;
      },
      Math.max(150, last + 3000 - performance.now()),
    );
  };
}

/** Lets a new line of text settle into place. */
export function settle(line: HTMLElement): void {
  if (calm()) return;
  line.animate(
    { opacity: [0, 1], transform: ["translateY(5px)", "none"] },
    { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
  );
}
