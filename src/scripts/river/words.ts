/**
 * Titles that drift in the river. A few of its lines carry them in place of water: the
 * characters keep the places the line has, so a title bends with the current, makes room for
 * the fish and moves on at the pace of its line. Only the blog's first page has them, so they
 * are a module and a program of their own, and the water of the other pages knows nothing of
 * them.
 */
import { standIn } from "../stand-in";
import { drift } from "./drift";
import { STRIDE } from "./format";
import { STIR } from "./water";
import type { Drifting } from "./drift";
import type { Cell } from "./look";
import type { Reach } from "./solve";
import type { Load, Program, Scene, Water } from "./water";

export interface Title {
  slug: string;
  text: string;
}

/** Of the lines of the river, every `EACH`th carries titles, from the middle of the first on. */
const EACH = 32;
/** So many lines on both sides of one with titles are left out, to give the letters room. */
const ROOM = 4;
const ROWS = 4;
const TITLES = 40;
/** Pixels from a letter in which a press is still meant for it. */
const REACH = 20;
/** What `uLit` is for a title that is not drawn; else it goes from -1, pale, to 1, salmon. */
const TAKEN = -2;
/** Characters of water between two titles of a line. */
const GAP = 13;
/** The water in the gaps, as it is drawn everywhere else in the river. */
const PLAIN = ["-", "~", "="];

const VERTEX = `#version 300 es
precision highp float;precision highp int;precision highp usampler2D;
uniform vec2 uView;uniform float uTop;
const vec2 Q[4]=vec2[4](vec2(-.5,-.5),vec2(.5,-.5),vec2(-.5,.5),vec2(.5,.5));
out vec2 vUv;flat out float vBold;flat out vec4 vInk;
${STIR}
layout(location=0)in vec4 a0;layout(location=1)in vec4 a1;layout(location=2)in vec4 b0;layout(location=3)in vec4 b1;
uniform float uTime,uSlots,uAlpha,uShift,uSide,uGlyphs;uniform usampler2D uText;
uniform float uPace[${ROWS}],uLength[${ROWS}],uLit[${TITLES}];uniform vec3 uSalmon;
void main(){
gl_Position=vec4(2.,2.,0.,1.);
if(a1.w<0.)return;
int row=int(a0.w)/${EACH};
float run=uSlots*uPace[row],phase=fract(run),slot=a0.z-floor(run),L=uLength[row];
float weight=mix(a1.y,b1.y,phase)*uAlpha;if(weight<.02)return;
uvec4 letter=texelFetch(uText,ivec2(int(slot-L*floor(slot/L)),row),0);
vec2 d=b0.xy-a0.xy;float l=length(d),f=phase,f2=f*f,f3=f2*f;
vec2 ta=vec2(cos(a1.x),sin(a1.x)),tb=vec2(cos(b1.x),sin(b1.x));
vec2 p=a0.xy*(2.*f3-3.*f2+1.)+b0.xy*(3.*f2-2.*f3)+(ta*(f3-2.*f2+f)+tb*(f3-f2))*l;
vec2 t=normalize(mix(ta,tb,f));p.y+=uShift;
if(inBox(p)){float r;vec2 n=body(p,r);weight*=smoothstep(.1,.75,length(n)/r);}
vec2 q=warp(p),v=warp(p+t*2.5)-q;
int glyph=int(letter.r);
if(letter.g==0u){
float seed=h2(vec2(slot,a0.w));
float tone=clamp(.08+.72*smoothstep(.22,.8,ns(vec2(slot*.14-uTime*.4,a0.w*.23)))+.62*(ns(p/vec2(300.,210.)+vec2(0.,-uTime*.05))-.42),0.,1.);
if(tone<.08)return;
glyph=seed<.1&&tone>.6?2:seed<.3?1:0;
vBold=smoothstep(.45,.85,tone);vInk=vec4(mix(uPale,uDeep,smoothstep(.12,.72,tone)),weight*smoothstep(.02,.36,tone)*mix(.5,1.,tone));
}else{
float lit=uLit[letter.g-1u];if(lit<-1.5)return;float on=max(lit,0.),off=max(-lit,0.);
vBold=on;vInk=vec4(mix(mix(uDeep,uSalmon,on),uPale,off),weight*(1.-.35*off));
}
if(vInk.a<.03)return;
float ang=atan(v.y,v.x),c=cos(ang),s=sin(ang);vec2 k=Q[gl_VertexID],z=k*uSide;
vec2 at=q+vec2(z.x*c-z.y*s,z.x*s+z.y*c)-vec2(0.,uTop);
gl_Position=vec4(at/uView*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
vUv=vec2((float(glyph)+.5+k.x)/uGlyphs,k.y+.5);
}`;

/** Which characters a line shows, one after the other, and to which title each belongs. */
interface Row {
  glyphs: number[];
  owners: number[];
}

const programs = new WeakMap<Water, Program>();

/** What a canvas of the river needs to draw the titles. */
interface Print {
  water: Water;
  load: Load;
  atlas: WebGLTexture;
  text: WebGLTexture;
}

/** A texture for one of the units that the water leaves free. */
function texture({ gl }: Water, unit: number, filter: number): WebGLTexture {
  const made = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, made);
  for (const [name, value] of [
    [gl.TEXTURE_MIN_FILTER, filter],
    [gl.TEXTURE_MAG_FILTER, filter],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const)
    gl.texParameteri(gl.TEXTURE_2D, name, value);
  return made;
}

export class Words {
  /** The reach without the lines that carry titles and the ones beside them. */
  readonly rest: Reach;
  readonly #titles: readonly Title[];
  readonly #lines: Float32Array;
  readonly #prints: readonly Print[];
  readonly #rows: Row[];
  readonly #pace = new Float32Array(ROWS);
  readonly #length = new Float32Array(ROWS);
  readonly #lit = new Float32Array(TITLES);
  readonly #aim = new Float32Array(TITLES);
  readonly #still = new Float32Array(4);
  #slugs: ReadonlySet<string> | undefined;
  #hand: string | undefined;
  #glyphs = 1;
  #side = 1;

  constructor(
    waters: readonly Water[],
    reach: Reach,
    titles: readonly Title[],
    cell: Cell,
    family: string,
    dpr: number,
  ) {
    this.#titles = titles.slice(0, TITLES);
    for (const water of waters) if (!programs.has(water)) programs.set(water, water.build(VERTEX));

    // Which lines carry a title is known by their number alone.
    const own: number[] = [];
    const data = reach.data.slice();
    for (let o = 0; o < data.length; o += STRIDE) {
      const line = data[o + 3]!;
      const off = Math.abs((line % EACH) - EACH / 2);
      if (off === 0) for (let i = 0; i < STRIDE; i++) own.push(data[o + i]!);
      if (off <= ROOM) data[o + 5] = 0;
    }
    this.rest = { ...reach, data };
    this.#lines = new Float32Array(own);

    const chars = [...new Set([...PLAIN, " ", ...this.#titles.map(({ text }) => text).join("")])];
    this.#rows = Array.from({ length: ROWS }, () => ({ glyphs: [], owners: [] }));
    this.#titles.forEach(({ text }, i) => {
      const { glyphs, owners } = this.#rows[(i * 3 + 1) % ROWS]!;
      for (const char of ` ${text} `) {
        glyphs.push(chars.indexOf(char));
        owners.push(i + 1);
      }
      for (let k = 0; k < GAP; k++) {
        glyphs.push(0);
        owners.push(0);
      }
    });
    this.#rows.forEach(({ glyphs }, i) => {
      this.#length[i] = glyphs.length || 1;
      this.#pace[i] = 0.62 + 0.5 * ((i * 0.618) % 1);
    });
    const letters = this.#cut(chars, cell, family, dpr);
    const carrying = { ...reach, data: this.#lines as Float32Array<ArrayBuffer> };
    this.#prints = waters.map((water) => ({
      water,
      load: water.load(carrying),
      text: this.#write(water),
      atlas: atlas(water, letters),
    }));
  }

  /** The rows as a picture of numbers, one pixel per character. */
  #write(water: Water): WebGLTexture {
    const { gl } = water;
    const width = Math.max(...this.#length);
    const cells = new Uint8Array(width * ROWS * 2);
    this.#rows.forEach(({ glyphs, owners }, row) =>
      glyphs.forEach((glyph, i) => {
        cells[(row * width + i) * 2] = glyph;
        cells[(row * width + i) * 2 + 1] = owners[i]!;
      }),
    );
    const made = texture(water, 2, gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RG8UI,
      width,
      ROWS,
      0,
      gl.RG_INTEGER,
      gl.UNSIGNED_BYTE,
      cells,
    );
    gl.activeTexture(gl.TEXTURE0);
    return made;
  }

  /** The letters on one base line and the water on its own middle, regular and bold in two channels. */
  #cut(chars: string[], { step, font: plain }: Cell, family: string, dpr: number): ImageData {
    const font = step / 0.6; // the width of a character of the font
    const side = Math.ceil(font * 1.6 * dpr);
    const sheet = document.createElement("canvas");
    sheet.width = side * chars.length;
    sheet.height = side;
    const ink = sheet.getContext("2d", { willReadFrequently: true })!;
    ink.textAlign = "center";
    ink.globalCompositeOperation = "lighter";
    for (const [weight, colour] of [
      [400, "#f00"],
      [700, "#0f0"],
    ] as const) {
      ink.fillStyle = colour;
      chars.forEach((char, i) => {
        const water = i < PLAIN.length;
        ink.font = `${weight} ${(water ? plain : font) * dpr}px ${family}`;
        const box = ink.measureText(char);
        const middle = (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2;
        ink.fillText(char, (i + 0.5) * side, side / 2 + (water ? middle : font * 0.3 * dpr));
      });
    }
    const image = ink.getImageData(0, 0, sheet.width, side);
    const { data } = image;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = (data[i]! * data[i + 3]!) / 255;
      data[i + 1] = (data[i + 1]! * data[i + 3]!) / 255;
      data[i + 3] = 255;
    }
    this.#glyphs = chars.length;
    this.#side = side / dpr;
    return image;
  }

  /** `slugs` come out in salmon and the others go pale; without them all are as dark as the water. */
  light(slugs: ReadonlySet<string> | undefined): void {
    this.#slugs = slugs;
    this.#titles.forEach(({ slug }, i) => {
      if (this.#aim[i] === TAKEN) return;
      const plain = slug === this.#hand ? 1 : 0;
      this.#aim[i] = slugs ? (slugs.has(slug) ? 1 : -1) : plain;
    });
  }

  /** The title under the hand comes out in salmon as well. */
  hand(slug: string | undefined): void {
    if (slug === this.#hand) return;
    this.#hand = slug;
    this.light(this.#slugs);
  }

  /** The title is gone from the water at once. */
  take(slug: string): void {
    const i = this.#titles.findIndex((title) => title.slug === slug);
    this.#aim[i] = this.#lit[i] = TAKEN;
  }

  /** The title nearest to a place in the page, if it is near enough to be pressed. */
  at(x: number, y: number, slots: number): Drifting | undefined {
    const lines = this.#lines;
    let near = REACH;
    let owner = 0;
    let line = -1;
    this.#each(slots, (at, one, who) => {
      const off = Math.hypot(lines[at]! - x, (lines[at + 1]! - y) * 1.2);
      if (!who || off >= near) return;
      near = off;
      owner = who;
      line = one;
    });
    if (!owner) return undefined;
    // From its first letter in the line to its last, near the one that was hit.
    let left = Infinity;
    let top = y;
    let end = { x: -Infinity, y };
    this.#each(slots, (at, one, who) => {
      const from = lines[at]!;
      if (one !== line || who !== owner || Math.abs(from - x) > 600) return;
      if (from < left) [left, top] = [from, lines[at + 1]!];
      if (from > end.x) end = { x: from, y: lines[at + 1]! };
    });
    const { slug, text } = this.#titles[owner - 1]!;
    const slope = Math.atan2(end.y - top, end.x - left);
    return { slug, text, left, top, slope };
  }

  /** Every character that is drawn: where it is in the data, its line, and the title it belongs to. */
  #each(slots: number, see: (at: number, line: number, owner: number) => void): void {
    const lines = this.#lines;
    for (let at = 0; at < lines.length; at += STRIDE) {
      if (lines[at + 7]! < 0) continue;
      const line = lines[at + 3]!;
      const row = Math.floor(line / EACH);
      const { owners } = this.#rows[row]!;
      const slot = Math.round(lines[at + 2]! - slots * this.#pace[row]!);
      see(at, line, owners[((slot % owners.length) + owners.length) % owners.length] ?? 0);
    }
  }

  /** Whether some title is still on its way to the colour it should have. */
  step(step: number): boolean {
    let moving = false;
    for (let i = 0; i < this.#titles.length; i++) {
      const off = this.#aim[i]! - this.#lit[i]!;
      if (Math.abs(off) < 0.004) this.#lit[i] = this.#aim[i]!;
      else {
        this.#lit[i] = this.#aim[i]! - off * Math.exp(-11 * step);
        moving = true;
      }
    }
    return moving;
  }

  /** Draws them on one of the canvases. */
  draw(sheet: number, scene: Scene, shift: number, alpha: number): void {
    const { water, load, atlas, text } = this.#prints[sheet]!;
    const { gl, inks } = water;
    const built = programs.get(water)!;
    // The titles keep still under the hand, so that they can be pressed.
    water.common(built, { ...scene, hand: this.#still });
    const { at } = built;
    gl.uniform1f(at.uTime!, scene.time);
    gl.uniform1f(at.uSlots!, scene.slots);
    gl.uniform1f(at.uAlpha!, alpha);
    gl.uniform1f(at.uShift!, shift);
    gl.uniform1f(at.uSide!, this.#side);
    gl.uniform1f(at.uGlyphs!, this.#glyphs);
    gl.uniform1fv(at.uPace!, this.#pace);
    gl.uniform1fv(at.uLength!, this.#length);
    gl.uniform1fv(at.uLit!, this.#lit);
    if (inks) {
      gl.uniform3fv(at.uDeep!, inks.deep);
      gl.uniform3fv(at.uPale!, inks.pale);
      gl.uniform3fv(at.uSalmon!, inks.salmon);
    }
    gl.uniform1i(at.uAtlas!, 1);
    gl.uniform1i(at.uText!, 2);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, text);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindBuffer(gl.ARRAY_BUFFER, load.buffer);
    water.pointers(0);
    // the last character of all has no next one
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.#lines.length / STRIDE - 1);
  }

  drop(): void {
    for (const { water, load, atlas, text } of this.#prints) {
      water.drop(load);
      water.gl.deleteTexture(atlas);
      water.gl.deleteTexture(text);
    }
  }
}

/** The letters, on the graphics card. */
function atlas(water: Water, { data, width, height }: ImageData): WebGLTexture {
  const { gl } = water;
  const made = texture(water, 1, gl.LINEAR);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA8,
    width,
    height,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array(data.buffer),
  );
  gl.activeTexture(gl.TEXTURE0);
  return made;
}

const pressed = new WeakSet<AbortSignal>();

/**
 * A title in the water can be pressed like the one in the list, whose link is followed. For
 * the keyboard and for readers of the screen there is only the list.
 */
export function pressable(signal: AbortSignal): void {
  if (pressed.has(signal)) return;
  pressed.add(signal);
  const water = document.querySelector<HTMLElement>('[data-reach="hero"]')!;
  let over = "";
  const point = (slug = ""): void => {
    if (slug === over) return;
    over = slug;
    water.style.cursor = slug && "pointer";
    drift.hand(slug || undefined);
  };
  water.addEventListener(
    "pointermove",
    ({ clientX, clientY, pointerType }) => {
      if (pointerType !== "touch") point(drift.at(clientX, clientY)?.slug);
    },
    { signal, passive: true },
  );
  water.addEventListener("pointerleave", () => point(), { signal });
  water.addEventListener(
    "click",
    ({ clientX, clientY, metaKey, ctrlKey }) => {
      // It may just have drifted out from under the hand.
      const title = drift.at(clientX, clientY) ?? drift.at(clientX + 30, clientY);
      const link =
        title &&
        document.querySelector<HTMLAnchorElement>(
          `[data-drift] a[data-title="${CSS.escape(title.slug)}"]`,
        );
      if (!link) return;
      if (metaKey || ctrlKey) {
        window.open(link.href, "_blank", "noopener");
        return;
      }
      standIn(title.slug, title.text, {
        left: `${title.left}px`,
        top: `${title.top - 13}px`,
        transform: `rotate(${title.slope}rad)`,
        transformOrigin: "0 50%",
        font: "600 17px / 26px var(--mono)",
        whiteSpace: "nowrap",
      });
      drift.take(title.slug);
      link.click();
    },
    { signal },
  );
}
