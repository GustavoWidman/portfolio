/** One arm of the delta: lines of characters above one another that drift along it to the right. */
import { INK } from "../letters";
import type { Source } from "../link";

export const CHARS = [
  { char: "-", size: 1 },
  { char: "~", size: 0.94 },
  { char: "=", size: 0.94 },
] as const;

/**
 * An instance is a character. `uRun` is how many places the water has run, so what a character
 * looks like goes with the number of its place in the water and not on the screen. `uArm` is
 * the width, a seed, how much of it is there and whether it is one of shimeji's; `uWay` its
 * middle in the river and after it has parted, and between which points it does so.
 */
export const STREAM: Source = [
  `#version 300 es
precision highp float;precision highp int;
uniform vec2 uView,uCell;uniform vec4 uArm,uWay;uniform float uRun,uSprite,uBend,uFront;uniform int uColumns,uReach;
uniform vec3 uPale,uDeep,uOwn;
const vec2 Q[4]=vec2[4](vec2(-.5,-.5),vec2(.5,-.5),vec2(-.5,.5),vec2(.5,.5));
out vec2 vUv;flat out float vBold;flat out vec4 vInk;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){
gl_Position=vec4(2.,2.,0.,1.);
float line=float(gl_InstanceID/uColumns-uReach),slot=float(gl_InstanceID%uColumns);
float away=abs(line)*uCell.y,own=uArm.w;
float weight=clamp(.5+(uArm.x*.5-away)/uCell.y,0.,1.)*uArm.z;
float place=slot-floor(uRun),late=h2(vec2(line+40.,uArm.y));
float x=(slot-1.+fract(uRun)+late)*uCell.x;
weight*=(1.-smoothstep(uView.x-min(84.,uView.x*.24),uView.x-4.,x))*(1.-smoothstep(uFront-110.,uFront,x));
if(weight<.03)return;
vec2 water=vec2(place*.13,line*.37+uArm.y*9.);
float tone=clamp(.1+1.05*smoothstep(.2,.82,ns(water))+.25*(ns(water*.31+7.)-.5),0.,1.);
float a=x*.0058,b=x*.0127+1.7,span=uWay.w-uWay.z,u=clamp((x-uWay.z)/span,0.,1.),apart=uWay.y-uWay.x;
float y=uWay.x+apart*u*u*(3.-2.*u)+line*uCell.y+uBend*(sin(a)+.45*sin(b));
float turn=atan(uBend*(.0058*cos(a)+.45*.0127*cos(b))+apart*6.*u*(1.-u)/span);
float seed=h2(vec2(place,line+uArm.y*13.));
float glyph=seed<.12&&tone>.55?2.:seed<.34?1.:0.;
float ink=weight*mix(.34+.22*own,1.,tone);
vec2 q=Q[gl_VertexID],z=q*uSprite;float c=cos(turn),s=sin(turn);
vec2 at=vec2(x,y)+vec2(z.x*c-z.y*s,z.x*s+z.y*c);
gl_Position=vec4(at/uView*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
vUv=vec2((glyph+.5+q.x)/${CHARS.length}.,q.y+.5);
vBold=mix(smoothstep(.45,.85,tone),1.,own*.6);
vInk=vec4(mix(mix(uPale,uDeep,smoothstep(.12,.72,tone)),uOwn,own),ink);
}`,
  INK,
];
