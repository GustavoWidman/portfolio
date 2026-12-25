/** A pool of the ladder: rows of characters under a surface, and what falls over its edge. */
import { INK } from "../letters";
import type { Source } from "../link";

export const CHARS = [
  { char: "-", size: 1 },
  { char: "~", size: 1 },
  { char: "=", size: 0.94 },
] as const;

/** Lines of water that fall side by side, and the characters in one of them. */
export const LANES = 3;
export const DROPS = 14;

/**
 * An instance is a character, first those of the pool, `uColumns` in a row, then those that
 * fall. `uPool` is the left edge, the height of the surface, the width and whether the pool is
 * rust's; `uNext` the left edge and the surface of the pool below it, and how much falls there.
 * A row runs slower the deeper it is.
 */
export const POOL: Source = [
  `#version 300 es
precision highp float;precision highp int;
uniform vec2 uView,uCell;uniform vec4 uPool;uniform vec3 uNext;uniform float uTime,uSprite,uSeed;uniform int uColumns,uRows;
uniform vec3 uPale,uDeep,uOwn;
const vec2 Q[4]=vec2[4](vec2(-.5,-.5),vec2(.5,-.5),vec2(-.5,.5),vec2(.5,.5));
out vec2 vUv;flat out float vBold;flat out vec4 vInk;
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){
gl_Position=vec4(2.,2.,0.,1.);
int body=uColumns*uRows;float own=uPool.w,ink,tone,turn,glyph;vec2 at;
if(gl_InstanceID<body){
float row=float(gl_InstanceID/uColumns),slot=float(gl_InstanceID%uColumns);
float run=uTime*mix(1.5,.35,min(1.,row/18.))+h2(vec2(row,uSeed))*7.;
float place=slot-floor(run),x=(slot-1.+fract(run))*uCell.x;
at=vec2(uPool.x+x,uPool.y+(row+.5)*uCell.y);
float depth=clamp((at.y-uPool.y)/max(1.,uView.y-uPool.y),0.,1.);
ink=smoothstep(-.35,.35,x/uCell.x)*smoothstep(-.35,.35,(uPool.z-x)/uCell.x)*clamp((uView.y-at.y)/uCell.y+.5,0.,1.);
if(ink<.03)return;
float swell=mix(1.7,.5,min(1.,row/3.)),a=at.x*.05+uTime*1.1+row*.5;
at.y+=swell*sin(a);turn=atan(swell*.05*cos(a));
tone=clamp(1.15*smoothstep(.24,.8,ns(vec2(place*.16+uSeed*9.,row*.42)))+.2*(ns(vec2(place*.05,row*.13+uSeed))-.5),0.,1.);
float seed=h2(vec2(place,row+uSeed*13.));
glyph=row<.5?1.:seed<.2&&tone>.55?2.:seed>.9?1.:0.;
ink*=row<.5?.85:mix(.85,.24,depth)*mix(.5,1.,tone);
if(row<.5)tone=max(tone,.62);
}else{
int i=gl_InstanceID-body;float lane=float(i/${DROPS}),slot=float(i%${DROPS});
float drop=uNext.y-uPool.y,gap=uNext.x-uPool.x-uPool.z;
float way=(slot-1.+fract(uTime*3.4+h2(vec2(lane,uSeed+3.))))*uCell.x*.86;
if(way<0.||way>drop+uCell.y*.4)return;
float out_=gap*.5+(lane-1.)*uCell.x*.36,u=way/max(drop,1.);
at=vec2(uPool.x+uPool.z+out_+uCell.x*.3*sqrt(u),uPool.y+uCell.y*.5+way);
turn=1.5708-.35*(1.-min(u*2.,1.));
tone=h2(vec2(slot-floor(uTime*3.4+h2(vec2(lane,uSeed+3.))),lane+uSeed));
glyph=tone>.8?1.:0.;ink=uNext.z*smoothstep(0.,.12,u)*(1.-.45*u)*mix(.5,.9,tone);
if(ink<.03)return;
}
vec2 q=Q[gl_VertexID],z=q*uSprite;float c=cos(turn),s=sin(turn);
gl_Position=vec4((at+vec2(z.x*c-z.y*s,z.x*s+z.y*c))/uView*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
vUv=vec2((glyph+.5+q.x)/${CHARS.length}.,q.y+.5);
vBold=mix(smoothstep(.45,.85,tone),1.,own*.4);
vInk=vec4(mix(mix(uPale,uDeep,smoothstep(.12,.72,tone)),uOwn,own),ink);
}`,
  INK,
];
