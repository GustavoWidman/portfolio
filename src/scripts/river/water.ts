/**
 * Draws the water with WebGL. Each character of the water is an instance that
 * travels from its own place along the line to the place of the next one, over and over, so
 * the whole river drifts without the page keeping track of anything. The hand, the eddies and
 * the fish bend the lines in the vertex shader.
 */
import { INK, letters } from "../art/letters";
import { webgl } from "../art/link";
import { BAND, STRIDE } from "./format";
import { GLYPHS } from "./glyphs";
import type { Cell, Inks } from "./look";
import type { Reach } from "./solve";

/** Eddies the shader has room for, and segments of the salmon's body. */
export const EDDIES = 12;
export const SEGMENTS = 13;
/** Lines of the rapids, and characters along each. */
const LANES = 64;
const RUN = 96;

export interface Scene {
  /** Top of the canvas on the page, and the time of the current. */
  top: number;
  time: number;
  slots: number;
  /** x, y, size, turn */
  eddies: Float32Array;
  /** x, y, reach, strength */
  hand: Float32Array;
  /** Segments of the body in the water: ax, ay, bx, by, and the half width at both ends. */
  segments: Float32Array;
  radii: Float32Array;
  /** left, top, right, bottom of the body with room to spare */
  box: Float32Array;
}

const COMMON = `#version 300 es
precision highp float;precision highp int;
uniform vec2 uView;uniform float uTop,uSprite;
const vec2 Q[4]=vec2[4](vec2(-.5,-.5),vec2(.5,-.5),vec2(-.5,.5),vec2(.5,.5));
out vec2 vUv;flat out float vBold;flat out vec4 vInk;
const float A[${GLYPHS.length}]=float[${GLYPHS.length}](${GLYPHS.map(({ angle }) => angle.toFixed(3)).join(",")});
void put(vec2 p,float angle,int glyph,float size){
float r=angle-A[glyph];r=(r-3.14159265*floor(r/3.14159265+.5))*.62;
vec2 q=Q[gl_VertexID],z=q*uSprite*size;float c=cos(r),s=sin(r);
vec2 at=p+vec2(z.x*c-z.y*s,z.x*s+z.y*c)-vec2(0.,uTop);
gl_Position=vec4(at/uView*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
vUv=vec2((float(glyph)+.5+q.x)/${GLYPHS.length}.,q.y+.5);
}
void none(){gl_Position=vec4(2.,2.,0.,1.);}
`;

/** What moves the water aside. `body` finds the nearest point of the fish; `warp` is all of it. */
export const STIR = `
uniform vec4 uEddy[${EDDIES}];uniform vec4 uHand,uBox;uniform vec4 uSeg[${SEGMENTS}];uniform vec2 uRad[${SEGMENTS}];
uniform vec3 uDeep,uPale;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec2 body(vec2 p,out float r){
float best=1e9;vec2 near=vec2(0.);r=1.;
for(int i=0;i<${SEGMENTS};i++){
vec2 a=uSeg[i].xy,d=uSeg[i].zw-a;float u=clamp(dot(p-a,d)/max(dot(d,d),1e-3),0.,1.),w=mix(uRad[i].x,uRad[i].y,u);
vec2 q=p-a-d*u;float l=length(q)/w;
if(l<best){best=l;r=w;near=q;}
}
return near;
}
bool inBox(vec2 p){return all(greaterThan(p,uBox.xy))&&all(lessThan(p,uBox.zw));}
vec2 warp(vec2 p){
for(int i=0;i<${EDDIES};i++){vec4 e=uEddy[i];if(e.w==0.)continue;vec2 d=p-e.xy;float u=dot(d,d)/(e.z*e.z);if(u>8.)continue;
float t=e.w*exp(-u),c=cos(t),s=sin(t);p=e.xy+vec2(d.x*c-d.y*s,d.x*s+d.y*c);}
if(uHand.w>.001){vec2 d=p-uHand.xy;float l=length(d)+.01,R=uHand.z;p+=d/l*R*uHand.w*exp(-l/R*.95);}
if(inBox(p)){float r;vec2 n=body(p,r);float l=length(n)+.01;
p+=n/l*r*exp(-l/r*.9)*1.02;}
return p;
}
`;

/**
 * A character of the water: where it is between its place and the next, how strong it is there
 * (light that travels with it, and slow patches that do not), how the body, the eddies and
 * the hand push it, and which glyph lies along the slope that leaves.
 *
 * All characters reach the next place at the same moment and take over what is known there, so
 * whatever they read from their place is mixed with the next one's. The clock is only ever
 * multiplied by constants: times something that changes along the line, a small step there
 * would grow into a jump as the page stays open.
 */
const WATER = `${COMMON}${STIR}
layout(location=0)in vec4 a0;layout(location=1)in vec4 a1;layout(location=2)in vec4 b0;layout(location=3)in vec4 b1;
uniform float uTime,uSlots,uAlpha,uShift,uRise;uniform vec2 uFade;
float rise(float y,float over){return y<uRise-300.?1.:smoothstep(0.,over,y-uRise);}
void main(){
if(a1.w<0.){none();return;}
float phase=fract(uSlots),slot=a0.z-floor(uSlots),line=a0.w;
float weight=mix(a1.y,b1.y,phase)*uAlpha,quick=mix(a1.z,b1.z,phase),clear=b1.w<0.?a1.w:mix(a1.w,b1.w,phase);
if(weight<.02){none();return;}
vec2 d=b0.xy-a0.xy;float L=length(d),f=phase,f2=f*f,f3=f2*f;
vec2 ta=vec2(cos(a1.x),sin(a1.x)),tb=vec2(cos(b1.x),sin(b1.x));
vec2 p=a0.xy*(2.*f3-3.*f2+1.)+b0.xy*(3.*f2-2.*f3)+(ta*(f3-2.*f2+f)+tb*(f3-f2))*L;
vec2 t=normalize(mix(ta,tb,f));p.y+=uShift;
weight*=(1.-smoothstep(uFade.x,uFade.y,p.y))*rise(p.y,60.+110.*h2(vec2(line,7.)));
float seed=h2(vec2(slot,line));
float along=ns(vec2(slot*.14-uTime*.4,line*.23));
float slow=ns(p/vec2(300.,210.)+vec2(0.,-uTime*.05));
float tone=clamp(.08+.72*smoothstep(.22,.8,along)+.62*(slow-.42)+.34*quick,0.,1.);
if(inBox(p)){float r;vec2 n=body(p,r);weight*=smoothstep(.1,.75,length(n)/r);}
vec2 q=warp(p);vec2 v=warp(p+t*2.5)-q;
vec2 push=q-p;float far=length(push);p+=push*min(1.,max(0.,clear-9.)/max(far,.01));
float ang=atan(v.y,v.x);if(ang>1.5708)ang-=3.14159265;else if(ang<=-1.5708)ang+=3.14159265;
float lean=abs(ang)+(seed-.5)*.12;
int glyph=lean<.52?(seed<.10&&tone>.6?2:seed<.30?1:0):lean<1.32?(ang<0.?3:4):(seed<.16?6:5);
float ink=weight*smoothstep(.02,.36,tone)*mix(.5,1.,tone);
if(ink<.03){none();return;}
vBold=smoothstep(.45,.85,tone);vInk=vec4(mix(uPale,uDeep,smoothstep(.12,.72,tone)),ink);
put(p,ang,glyph,1.);
}`;

/**
 * The rapids: lanes of characters that rush along the window while the visitor is carried
 * away, dense in the middle and gone towards the sides, parted by the fish like all water.
 * `uRun` is how far the water has run; every lane has a pace of its own.
 */
const RAPIDS = `${COMMON}${STIR}
uniform float uRun,uAlpha,uX,uWide;uniform vec2 uWindow,uCell;
void main(){
float lane=float(gl_InstanceID/${RUN})-${LANES / 2}.,slot=float(gl_InstanceID%${RUN});
float seed=h2(vec2(lane,3.)),pace=.62+.5*seed,off=lane*uCell.y;
float edge=exp(-pow(off/uWide,2.)*2.2);if(edge*uAlpha<.03){none();return;}
float span=uCell.x*${RUN}.,run=slot*uCell.x+seed*span-uRun*pace;float turn=floor(run/span);
float y=run-turn*span;if(y>uWindow.y+40.){none();return;}
float along=(y+uRun*pace)*.006,sway=sin(y*.0061+lane*.05)*uWide*.09;
vec2 p=vec2(uX+off+sway,uWindow.x-20.+y),t=normalize(vec2(cos(y*.0061+lane*.05)*uWide*.00055,1.));
float tone=smoothstep(.36,.8,ns(vec2(along*2.6,lane*.37)));
float weight=edge*uAlpha*smoothstep(0.,120.,y)*smoothstep(uWindow.y+20.,uWindow.y-120.,y);
if(inBox(p)){float r;vec2 n=body(p,r);weight*=smoothstep(.1,.75,length(n)/r);}
vec2 q=warp(p),v=warp(p+t*2.5)-q;float ang=atan(v.y,v.x);
if(ang>1.5708)ang-=3.14159265;else if(ang<=-1.5708)ang+=3.14159265;
float lean=abs(ang)+(seed-.5)*.12,ink=weight*tone;if(ink<.03){none();return;}
vBold=smoothstep(.5,.9,tone);vInk=vec4(mix(uPale,uDeep,tone*.8),ink);
put(q,ang,lean<1.32?(ang<0.?3:4):(seed<.2?6:5),1.);
}`;

export interface Program {
  program: WebGLProgram;
  at: Record<string, WebGLUniformLocation | null>;
}

/** The water of one reach on the graphics card. */
interface Load {
  buffer: WebGLBuffer;
  bands: Uint32Array;
  top: number;
}

export class Water {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  #water!: Program;
  #rapids?: Program;
  #atlas!: WebGLTexture;
  inks?: Inks;
  #cell: Cell = { font: 15, step: 10, line: 11 };
  #sprite = 1;
  #width = 0;
  #height = 0;
  #shift = 0;

  /** Throws when the browser has no WebGL2. */
  constructor(canvas: HTMLCanvasElement) {
    const gl = webgl(canvas, {
      alpha: true,
      antialias: false,
      depth: false,
      premultipliedAlpha: true,
      powerPreference: "low-power",
    });
    if (!gl) throw new Error("no webgl2");
    this.canvas = canvas;
    this.gl = gl;
    this.setUp();
  }

  /** Everything that lives on the graphics card but the water itself; again after a lost context. */
  setUp(): void {
    const gl = this.gl;
    this.#water = this.build(WATER);
    this.#rapids = undefined;
    this.#atlas = gl.createTexture()!;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(gl.createVertexArray());
  }

  /** A program of the graphics card, with the places of its uniforms. */
  build(vertex: string): Program {
    const gl = this.gl;
    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, INK],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      if (import.meta.env.DEV && !gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
      }
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(program) ?? "program");
    const at: Program["at"] = {};
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(program, i)!;
      at[name.replace("[0]", "")] = gl.getUniformLocation(program, name);
    }
    return { program, at };
  }

  /** Size of the canvas in CSS pixels. */
  size(width: number, height: number, dpr: number): void {
    this.#width = width;
    this.#height = height;
    this.canvas.width = Math.round(width * dpr);
    this.canvas.height = Math.round(height * dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
  }

  /** Draws the characters once, regular and bold in two channels of one texture. */
  glyphs(cell: Cell, family: string, dpr: number): void {
    this.#cell = cell;
    this.#sprite = letters(this.gl, this.#atlas, GLYPHS, cell.font, family, dpr);
  }

  colours(inks: Inks): void {
    const gl = this.gl;
    this.inks = inks;
    for (const one of [this.#water, this.#rapids]) {
      if (!one) continue;
      gl.useProgram(one.program);
      gl.uniform3fv(one.at.uDeep!, inks.deep);
      gl.uniform3fv(one.at.uPale!, inks.pale);
    }
  }

  load({ data, bands, top }: Reach): Load {
    const gl = this.gl;
    const buffer = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buffer, bands, top };
  }

  drop({ buffer }: Load): void {
    this.gl.deleteBuffer(buffer);
  }

  begin(scene: Scene): void {
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, this.#atlas);
    this.common(this.#water, scene);
    const { at } = this.#water;
    gl.uniform1f(at.uTime!, scene.time);
    gl.uniform1f(at.uSlots!, scene.slots);
  }

  /** What every program that draws in this water needs to know; makes it the current one. */
  common({ program, at }: Program, scene: Scene): void {
    const gl = this.gl;
    gl.useProgram(program);
    gl.uniform2f(at.uView!, this.#width, this.#height);
    gl.uniform1f(at.uTop!, scene.top);
    gl.uniform1f(at.uSprite!, this.#sprite);
    gl.uniform4fv(at.uEddy!, scene.eddies);
    gl.uniform4fv(at.uHand!, scene.hand);
    gl.uniform4fv(at.uBox!, scene.box);
    gl.uniform4fv(at.uSeg!, scene.segments);
    gl.uniform2fv(at.uRad!, scene.radii);
  }

  /**
   * The page the next reaches belong to: how far it lies from where it was solved, how much of
   * it shows, where it thins out into the sea, and where it comes out from under the stage.
   */
  course(shift: number, alpha: number, fade: readonly [number, number], rise: number): void {
    const gl = this.gl;
    const { program, at } = this.#water;
    gl.useProgram(program);
    this.#shift = shift;
    gl.uniform1f(at.uShift!, shift);
    gl.uniform1f(at.uAlpha!, alpha);
    gl.uniform2f(at.uFade!, fade[0] + shift, fade[1] + shift);
    gl.uniform1f(at.uRise!, rise + shift);
  }

  /** The characters of a reach between two heights of the page. */
  draw({ buffer, bands, top }: Load, from: number, to: number): void {
    const last = bands.length - 1;
    const head = top + this.#shift;
    const a = Math.min(last, Math.max(0, Math.floor((from - head) / BAND)));
    const b = Math.min(last, Math.max(0, Math.ceil((to - head) / BAND)));
    const start = bands[a]!;
    // the last character of all has no next one
    const count = Math.min(bands[b]!, bands[last]! - 1) - start;
    if (count <= 0) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    this.pointers(start);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }

  /** Compiles the rapids, before anybody waits for them. */
  prepare(): void {
    if (this.#rapids) return;
    this.#rapids = this.build(RAPIDS);
    if (this.inks) this.colours(this.inks);
  }

  /** `x` is the middle of the rapids and `run` how far they have run; the window is `tall` from `top`. */
  rapids(scene: Scene, x: number, run: number, alpha: number, top: number, tall: number): void {
    const gl = this.gl;
    this.prepare();
    const { at } = this.#rapids!;
    this.common(this.#rapids!, scene);
    const { step, line } = this.#cell;
    gl.uniform1f(at.uRun!, run);
    gl.uniform1f(at.uAlpha!, alpha);
    gl.uniform1f(at.uX!, x);
    gl.uniform1f(at.uWide!, Math.min(this.#width * 0.3, 300));
    gl.uniform2f(at.uWindow!, top, tall);
    gl.uniform2f(at.uCell!, Math.max(step * 1.25, (tall + 60) / RUN), line);
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, LANES * RUN);
  }

  /** Reads characters from the buffer that is bound, `start` of them in. */
  pointers(start: number): void {
    const gl = this.gl;
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIDE * 4, start * STRIDE * 4 + i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
  }
}
export type { Load };
