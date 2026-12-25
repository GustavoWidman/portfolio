import { GLYPH, source } from "../coeus/gl";

const MOON_VERTEX = `
layout(location=0) in vec2 q;uniform vec2 size;uniform vec4 at[6];out vec2 px;flat out int id;
void main(){id=gl_InstanceID;vec4 m=at[id];px=(q*2.-1.)*(m.z+2.);vec2 p=m.xy+px*vec2(1.,-1.);
gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);}`;

/**
 * A moon in characters. The land is a baked map of craters; the chart is drawn on it as a line
 * round the equator with a dark sea below. It turns with the ground, so the newest sample
 * comes up on the right.
 */
const MOON_FRAGMENT = `
in vec2 px;flat in int id;uniform vec4 at[6],now[6];uniform sampler2D land;
uniform vec3 ground,paper,shade,ink,deep;uniform float time,dark,cell;
out vec4 o;${GLYPH}
const float SPIN=.07;
float sampled(float k){return pow(hash(vec2(k*7.,k*3.+5.)),1.5);}
float load(float x){
  x=(x+time*SPIN)*3.1;float k=floor(x),f=x-k;f=f*f*(3.-2.*f);
  return .16+.66*mix(sampled(k),sampled(k+1.),f)+.035*sin(x*8.);
}
// The point of the ground seen at p, as turn and latitude. The axis leans a little to the left.
vec2 spot(vec2 p){
  float l=dot(p,p);if(l>.97)p*=sqrt(.97/l);
  vec3 n=vec3(p,sqrt(1.-dot(p,p)));
  return vec2(atan(n.x*.978+n.y*.208,n.z),asin(clamp(n.y*.978-n.x*.208,-1.,1.)));
}
float gone(vec2 p){
  // The shadow of an eclipse crosses from the left and leaves on the right.
  float s=now[id].x;if(s==0.)return 0.;
  float middle=s<=1.?mix(-2.75,-.05,s):mix(-.05,2.75,s-1.);
  return 1.-smoothstep(1.1,1.52,distance(p,vec2(middle,-.12*middle)));
}
float lit(vec2 p,vec2 g){
  float l=dot(p,p);if(l>.99)p*=sqrt(.99/l);
  vec3 map=texture(land,vec2((g.x+time*SPIN)/6.28318+.5,g.y/3.14159+.5)).rgb;
  vec3 n=normalize(vec3(p,sqrt(1.-dot(p,p)))+vec3((map.xy-.5)*1.7,0.));
  return smoothstep(-.3,.92,dot(n,normalize(vec3(-.62,.5,.6))))*(.56+.5*map.z);
}
// How far the line runs above p, in the units of the chart.
float above(vec2 p){vec2 g=spot(p);return load(g.x)-(g.y+.5)/1.0;}
void main(){
  float R=at[id].z,far=length(px),aa=fwidth(far);
  float disc=1.-smoothstep(R-aa,R+aa*.2,far);
  if(disc<=0.)discard;
  vec2 box=vec2(cell,cell/.6),c=floor(px/box),f=px/box-c,p=(c+.5)*box/R,q=px/R;
  vec2 g=spot(p),fine=spot(q);
  float covered=gone(p),veil=gone(q),warm=now[id].z;
  float held=step(g.x/3.14159+.5,now[id].y*1.05)*step(abs(g.x),1.36);

  float rows=1.*R/box.y,mid=above(p)*rows;
  float left=above(p-vec2(box.x*.5/R,0.))*rows,right=above(p+vec2(box.x*.5/R,0.))*rows;
  bool line=held>.5&&min(mid,min(left,right))<.5&&max(mid,max(left,right))>-.5;
  bool sea=held>.5&&mid>0.&&g.y>-.52;
  float tone=lit(p,g),body_=lit(q,fine);
  float under=held*smoothstep(-.02,.02,above(q))*step(-.52,fine.y);
  body_*=1.-under*.42;if(sea)tone*=.52;
  tone=clamp(tone*(1.-covered)+warm*.05,0.,1.);body_=clamp(body_*(1.-veil)+warm*.05,0.,1.);
  tone+=(hash(c+31.)-.5)*.1;

  vec3 body=mix(shade,paper,body_);
  float weight=mix(1.-tone*1.08,tone*1.02,dark);
  weight=mix(weight,.13+.1*hash(c+3.),covered);
  vec2 dx=vec2(dFdx(px.x)/box.x,0.),dy=vec2(0.,dFdy(px.y)/box.y);
  float t=glyph(dense(weight),f,dx,dy);
  vec3 mark=mix(mix(ink,body,tone*.25),mix(body,ink,.3+.7*tone),dark);
  vec3 col=mix(body,mark,t*.88);
  if(line){
    float slope=right-left,code=abs(slope)<.8?45.:slope>0.?47.:92.;
    float l=glyph(code,f,dx,dy);
    vec3 bright=mix(deep,ink,dark);
    col=mix(col,mix(bright,mix(paper,ground,dark),l*.85),(1.-covered)*mix(.55+.45*clamp(body_*2.,0.,1.),1.,1.-dark));
  }
  col=mix(col,ground,veil*mix(.74,.5,dark));
  float a=disc*at[id].w;o=vec4(col*a,a);
}`;

export const MOON = source(MOON_VERTEX, MOON_FRAGMENT);
