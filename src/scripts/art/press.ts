/**
 * Prints moving pictures in characters, all of it on the graphics chip. A piece says in GLSL how
 * much ink lies on each of the 3 x 5 samples of a cell. A first pass, one pixel per cell, finds
 * the character whose own ink lies most like that, as `norn/engrave.ts` does for pictures that
 * stand still. A second one stamps the characters on the canvas, each on whole pixels.
 */
import { GLYPHS, HEAVIEST, SX, SY, WEIGHT, random } from "./norn/engrave";
import { link, webgl } from "./link";
import type { Program, Source } from "./link";

const HEAD = "#version 300 es\nprecision highp float;precision highp int;\n";
/** One triangle over everything. */
const COVER = `${HEAD}void main(){gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.);}`;
const GRAIN = 256;
/** How many colours a piece may print in. */
const INKS = 20;

/** Smooth noise from 0 to 1, a value on every whole number. */
const NOISE = `uniform sampler2D grain;
float noise(vec2 p){vec2 i=floor(p),f=p-i;return texture(grain,(i+f*f*(3.-2.*f)+.5)/${GRAIN}.).r;}`;

/**
 * What a piece writes: `prepare(cell)`, called first; `ink(p)`, the ink of a sample, whose
 * places count from the lower left; and `tone(mean)`, which colour the cell is printed in, or
 * -1 for none, with `faint` as far as it is to be seen.
 */
const cells = (piece: string): Source => [
  COVER,
  `${HEAD}uniform sampler2D marks;out vec4 o;float faint=1.;${NOISE}
${piece}
void main(){
  ivec2 at=ivec2(gl_FragCoord.xy);prepare(at);
  vec4 cell[4];float mean=0.;
  for(int k=0;k<${SX * SY};k++){
    float v=clamp(ink(vec2(at*ivec2(${SX},${SY})+ivec2(k%${SX},${SY - 1}-k/${SX}))+.5),0.,1.);
    cell[k>>2][k&3]=v*.8;mean+=v;
  }
  mean/=${SX * SY}.;o=vec4(0.);
  int hue=tone(mean);
  if(mean<.018||hue<0)return;
  float weight=min(1.,mean)*${HEAVIEST.toFixed(5)},best=1e9;int found=0;
  for(int i=1;i<${GLYPHS.length};i++){
    vec4 a=texelFetch(marks,ivec2(0,i),0)-cell[0],b=texelFetch(marks,ivec2(1,i),0)-cell[1],
      c=texelFetch(marks,ivec2(2,i),0)-cell[2],d=texelFetch(marks,ivec2(3,i),0);
    float off=d.w-weight;vec3 e=d.xyz-cell[3].xyz;
    float far=off*off*${WEIGHT * SX * SY}.+dot(a,a)+dot(b,b)+dot(c,c)+dot(e,e);
    if(far<best){best=far;found=i;}
  }
  o=vec4(float(found)/255.,float(hue)/255.,faint,1.);
}`,
];

const STAMP: Source = [
  COVER,
  `${HEAD}uniform sampler2D cells,sheet;uniform ivec2 size,left;uniform vec4 inks[${INKS}];out vec4 o;
void main(){
  o=vec4(0.);ivec2 p=ivec2(gl_FragCoord.xy)-left;
  if(p.x<0||p.y<0)return;
  ivec2 c=p/size;if(any(greaterThanEqual(c,textureSize(cells,0))))return;
  vec4 cell=texelFetch(cells,c,0);int mark=int(cell.r*255.+.5);if(mark==0)return;
  vec4 ink=inks[int(cell.g*255.+.5)];
  vec2 cut=texelFetch(sheet,ivec2(mark,0)*size+p%size,0).rg;
  float a=(ink.a>.5?cut.g:cut.r)*cell.b;o=vec4(ink.rgb*a,a);
}`,
];

export interface Ink {
  color: readonly number[];
  bold?: boolean;
}

/** Draws something into a texture once, for `ink` to read: a pixel per sample. */
export interface Bake {
  fragment: string;
  /** The name `ink` knows the texture by. */
  name: string;
}

export interface Press {
  /** Cells across and up. */
  readonly cols: number;
  readonly rows: number;
  /** Fits the picture into `width` x `height` CSS pixels, in characters about `wide` across. */
  resize(width: number, height: number, dpr: number, wide: number, set?: Set): void;
  inks(inks: readonly Ink[]): void;
  print(set: Set): void;
}

/** Hands a pass its uniforms. */
export type Set = (gl: WebGL2RenderingContext, at: Program["at"]) => void;

function texture(gl: WebGL2RenderingContext, unit: number, filter: number, wrap: number): void {
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, name, filter);
  for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, name, wrap);
}

/** The strokes side by side, regular in red and bold in green, each in a cell of its own. */
function sheet(cw: number, ch: number, family: string): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = cw * GLYPHS.length;
  canvas.height = ch;
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  pen.textAlign = "center";
  const cut = (weight: number): Uint8ClampedArray => {
    pen.clearRect(0, 0, canvas.width, ch);
    pen.font = `${weight} ${cw / 0.6}px ${family}`;
    GLYPHS.forEach(({ code }, i) => {
      pen.save();
      pen.beginPath();
      pen.rect(i * cw, 0, cw, ch);
      pen.clip();
      pen.fillText(String.fromCharCode(code), (i + 0.5) * cw, ch * 0.76);
      pen.restore();
    });
    return pen.getImageData(0, 0, canvas.width, ch).data;
  };
  const both = pen.createImageData(canvas.width, ch);
  const [regular, bold] = [cut(400), cut(700)];
  for (let i = 0; i < both.data.length; i += 4) {
    both.data[i] = regular[i + 3]!;
    both.data[i + 1] = bold[i + 3]!;
    both.data[i + 3] = 255;
  }
  return both;
}

const [CELLS, SHEET, MARKS, NOISES, BAKED] = [0, 1, 2, 3, 4];

export async function press(
  canvas: HTMLCanvasElement,
  family: string,
  piece: string,
  bake?: Bake,
): Promise<Press> {
  const context = webgl(canvas, { alpha: true, antialias: false, depth: false });
  if (!context) throw new Error("no webgl2");
  const gl = context;
  const sources = [cells(piece), STAMP];
  if (bake) sources.push([COVER, `${HEAD}out vec4 o;${bake.fragment}`]);
  const [first, second, once] = (await link(gl, sources)) as [Program, Program, Program?];
  gl.disable(gl.BLEND);
  gl.bindVertexArray(gl.createVertexArray());

  texture(gl, CELLS!, gl.NEAREST, gl.CLAMP_TO_EDGE);
  const printed = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, printed);
  const target = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture;
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
  texture(gl, SHEET!, gl.NEAREST, gl.CLAMP_TO_EDGE);
  texture(gl, MARKS!, gl.NEAREST, gl.CLAMP_TO_EDGE);
  const strokes = Uint8Array.from(
    GLYPHS.flatMap(({ ink, mean }) => [...ink, mean]),
    (x) => Math.round(x * 255),
  );
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    4,
    GLYPHS.length,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    strokes,
  );
  texture(gl, NOISES!, gl.LINEAR, gl.REPEAT);
  const chance = random(7);
  const grain = Uint8Array.from({ length: GRAIN * GRAIN }, () => chance() * 256);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, GRAIN, GRAIN, 0, gl.RED, gl.UNSIGNED_BYTE, grain);
  let baking: WebGLFramebuffer | undefined;
  if (bake) {
    texture(gl, BAKED!, gl.NEAREST, gl.CLAMP_TO_EDGE);
    baking = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, baking);
    const baked = gl.getParameter(gl.TEXTURE_BINDING_2D) as WebGLTexture;
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, baked, 0);
  }

  first.use();
  gl.uniform1i(first.at("marks"), MARKS!);
  gl.uniform1i(first.at("grain"), NOISES!);
  if (bake) gl.uniform1i(first.at(bake.name), BAKED!);
  second.use();
  gl.uniform1i(second.at("cells"), CELLS!);
  gl.uniform1i(second.at("sheet"), SHEET!);

  let [cols, rows, cw] = [0, 0, 0];

  /** An empty picture of cells or samples in the texture of `unit`. */
  const room = (unit: number, width: number, height: number): void => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  };

  return {
    get cols() {
      return cols;
    },
    get rows() {
      return rows;
    },
    resize(width, height, dpr, wide, set) {
      const ratio = Math.min(dpr, width < 480 ? 3 : 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const across = Math.max(3, Math.round(wide * ratio));
      const up = Math.round((across * SY) / SX);
      cols = Math.max(1, Math.floor(canvas.width / across));
      rows = Math.max(1, Math.ceil(canvas.height / up));
      room(CELLS!, cols, rows);
      second.use();
      gl.uniform2i(second.at("size"), across, up);
      gl.uniform2i(second.at("left"), (canvas.width - cols * across) >> 1, 0);
      if (across !== cw) {
        cw = across;
        gl.activeTexture(gl.TEXTURE0 + SHEET!);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA8,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          sheet(across, up, family),
        );
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      }
      if (!once || !baking) return;
      room(BAKED!, cols * SX, rows * SY);
      gl.bindFramebuffer(gl.FRAMEBUFFER, baking);
      gl.viewport(0, 0, cols * SX, rows * SY);
      once.use();
      set?.(gl, once.at);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    inks(inks) {
      second.use();
      const all = inks.flatMap(({ color, bold }) => [...color, bold ? 1 : 0]);
      gl.uniform4fv(second.at("inks"), all);
    },
    print(set) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, printed);
      gl.viewport(0, 0, cols, rows);
      first.use();
      set(gl, first.at);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      second.use();
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
