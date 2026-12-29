/**
 * The sword of surtr's menu and its fire, as ink for the press. Both follow the bootloader:
 * the solid is that of `testbed/src/bin/engrave.rs`, the fire that of `src/draw/blaze.rs`.
 */

/** How high the picture is in the units of the solid, and the samples the fire counts them in. */
export const HIGH = 3.72;
export const SAMPLES = 400;
/** The foot of the blade from the middle of the picture, in those samples, and where the guard is. */
export const FOOT = [-11, -154] as const;
export const HILT = 250;

/** The solid, lit from the upper left: ink in red, what it is made of in green, how near in blue. */
export const SOLID = `
uniform vec3 view;   // middle of the picture in samples, and the length of a sample
const float GUARD=2.12;
float some(ivec3 p){
  uvec3 u=uvec3(p);uint n=u.x*374761393u^u.y*668265263u^u.z*1440662683u;
  n=(n^(n>>13))*1274126177u;return float(n^(n>>16))/4294967295.;
}
float rough(vec3 p){
  ivec3 i=ivec3(floor(p));vec3 f=smoothstep(0.,1.,fract(p));ivec2 e=ivec2(0,1);
  return mix(
    mix(mix(some(i),some(i+e.yxx),f.x),mix(some(i+e.xyx),some(i+e.yyx),f.x),f.y),
    mix(mix(some(i+e.xxy),some(i+e.yxy),f.x),mix(some(i+e.xyy),some(i+e.yyy),f.x),f.y),f.z);
}
// The sword leans, and is turned a little.
vec3 held(vec3 p){
  p.xy=mat2(cos(-.13),sin(-.13),-sin(-.13),cos(-.13))*p.xy;
  p.xz=mat2(cos(.34),sin(.34),-sin(.34),cos(.34))*p.xz;return p;
}
float block(vec3 p,vec3 size,float round){
  vec3 q=abs(p)-size+round;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-round;
}
float hills(vec2 p){
  return .17*exp(-dot(p,p)*1.9)+.13*(rough(vec3(p.x*2.6,.3,p.y*2.6))-.5)
    +.05*(rough(vec3(p.x*7.,5.,p.y*7.))-.5);
}
// How far the closest thing is, and what it is: steel, brass, leather or the ground.
vec2 solid(vec3 at){
  vec3 p=held(at);float x=abs(p.x),up=p.y-GUARD,ring=length(p.xz);
  float wide=mix(.17,.27,smoothstep(-.2,GUARD,p.y));
  float groove=.05*(1.-smoothstep(.03,.075,x))*smoothstep(.12,.3,p.y);
  float thick=.115*(1.-min(x/wide,1.))+.006-groove;
  float steel=max(max(max((abs(p.z)-thick)*.5,(x-wide)*.8),up),-.4-p.y);
  float across=x/.62;
  steel=min(steel,.8*block(vec3(p.x,up-.02+.07*across*across,p.z),vec3(.62,.062+.03*across,.095),.03));
  float top=up-.68;
  steel=min(steel,block(vec3(p.x,top,p.z),vec3(.24,.05,.1),.04));
  steel=min(steel,length(vec3(p.x,top-.1,p.z*1.25))-.155);
  steel=min(steel,length(vec3(x-.165,top-.055,p.z*1.25))-.095);
  float grip=.75*max(max(length(vec2(p.x*.9,p.z))-.082-.016*sin(p.y*46.+p.z*5.)
    -.02*(1.-smoothstep(0.,.5,up)),-up),up-.62);
  float brass=min(length(vec2(ring-.09,up-.115)),length(vec2(ring-.09,up-.59)))-.03;
  vec2 found=vec2(steel,1.);
  if(brass<found.x)found=vec2(brass,2.);
  if(grip<found.x)found=vec2(grip,3.);
  float ground=(at.y-hills(at.xz))*.5;
  return ground<found.x?vec2(ground,4.):found;
}
vec4 march(vec3 from,vec3 way,float reach,int most){
  float far=0.;
  for(int i=0;i<most;i++){
    vec3 p=from+way*far;vec2 d=solid(p);
    if(d.x<.0011)return vec4(p,d.y);
    far+=d.x*.75;if(far>reach)break;
  }
  return vec4(0.);
}
void main(){
  o=vec4(0.);
  vec2 q=(gl_FragCoord.xy-view.xy)*view.z;
  // From a little above, without perspective.
  float s=sin(.2),c=cos(.2);vec3 way=vec3(0.,-s,-c);
  vec4 hit=march(vec3(.03+q.x,1.52,0.)+vec3(0.,c,-s)*q.y-way*5.,way,12.,220);
  if(hit.w<.5)return;
  vec3 p=hit.xyz;vec2 e=vec2(.002,0.);
  vec3 n=normalize(vec3(solid(p+e.xyy).x-solid(p-e.xyy).x,solid(p+e.yxy).x-solid(p-e.yxy).x,
    solid(p+e.yyx).x-solid(p-e.yyx).x));
  vec3 key=normalize(vec3(-.8,.5,.6));
  float lit=march(p+n*.012,key,6.,160).w>.5?0.:max(dot(n,key),0.);
  float open=0.;
  for(int i=1;i<6;i++){float l=float(i)*.05;open+=max(l-solid(p+n*l).x,0.)/exp2(float(i));}
  open=clamp(1.-open*5.,0.,1.);
  float shine=lit>0.?pow(max(dot(n,normalize(key-way)),0.),36.):0.;
  float edge=pow(max(1.+dot(n,way),0.),3.),ink=0.,near=1.;vec3 h=held(p);
  if(hit.w<1.5)ink=(.13+.86*lit)*mix(.5,1.,open)+shine*.4+edge*.25+.1*(rough(h*vec3(30.,3.,8.))-.5);
  else if(hit.w<2.5)ink=.2+.6*lit+shine*.5;
  else if(hit.w<3.5)ink=(.12+.6*lit)*open+.1*(rough(h*14.)-.5);
  else{
    ink=(.06+.5*lit)*mix(.4,1.,open)+.25*(rough(p*9.)-.5);
    near=1.-smoothstep(.45,1.5,length(vec2(p.x,p.z*.7)));
  }
  o=vec4(clamp(ink,0.,1.),hit.w/4.,near,1.);
}`;

export const BLAZE = `
uniform sampler2D sword;
uniform float time;
uniform vec3 place;   // foot of the blade in samples, and how many of them one of the fire's is
uniform vec2 heat;    // how high the fire reaches, and how much is to be seen
uniform float paper;  // how much of a sheet of paper the ground is, or else of a screen
float here[15],burn[15];int nth,made;bool burning;float hot;
float grit(float x,float y){return noise(vec2(x,y)/16.);}
float fire(vec2 p){
  float ms=time*1000.,up=p.y;
  // The blade leans to the left, and the fire with it. Tongues sway more at their tips.
  float lane=p.x+(grit(p.x/3.,up*.75-ms/9.)-.5)*max(up,0.)*.182;
  float aside=clamp((lane+up*.129)/(20.+36.*(heat.x+60.)/310.),-2.,2.);
  // Each lane burns as high as it likes at the moment, those in the middle highest.
  float wish=grit(lane*3.,ms/24.)*.75+grit(lane*7.+90.,ms/11.)*.25;
  float tall=heat.x*(1.172-aside*aside)*(wish+.35);
  if(tall<=0.)return 0.;
  // It is rooted a little below the ground, less so at its sides.
  float left=up<0.?1.+up/16.-abs(aside)*.5:1.-up/tall;
  // Gaps and lights in it rise.
  return clamp(left-.117-abs(aside)/6.+(grit(lane*4.,up*1.5-ms/4.)-.5)*1.5,0.,1.);
}
void prepare(ivec2 at){
  int votes[5];for(int i=0;i<5;i++)votes[i]=0;
  nth=made=0;hot=0.;faint=heat.y;float all=0.;
  ivec2 low=at*ivec2(3,5);
  float up=(float(low.y)+2.5-place.y)/place.z;bool warm=up>-18.&&up<heat.x*1.25+10.;
  for(int k=0;k<15;k++){
    ivec2 s=low+ivec2(k%3,4-k/3);vec4 t=texelFetch(sword,s,0);
    votes[int(t.g*4.+.5)]++;
    // On paper the ink is the shadow, not the light.
    here[k]=t.a*t.b*mix(t.r,clamp((t.g>.9?.5:1.02)-1.12*t.r,.05,1.),paper);all+=here[k];
    if(warm){burn[k]=fire((vec2(s)+.5-place.xy)/place.z);hot+=burn[k];}
  }
  for(int i=1,most=0;i<5;i++)if(votes[i]>most){most=votes[i];made=i;}
  hot/=15.;burning=hot>=(all>.27?.47:.031);
}
float ink(vec2 p){int k=nth++;return burning?burn[k]:here[k];}
int tone(float mean){
  if(burning)return mean<.14?9:mean<.33?10:mean<.59?11:mean<.855?12:13;
  if(made<3&&hot>.055)return hot>.235?8:7;
  if(made==1)return mean>.52?2:mean>.26?1:0;
  if(made==2)return mean>.42?4:3;
  return mean>.34?6:5;
}`;

/** Steel that glows, dull and bright, and the fire from its edge to its heart. */
export const FIRE = {
  dark: ["#b0502a", "#ff9a55", "#6b2415", "#b23c18", "#e8692a", "#ffa350", "#ffe0ad"],
  light: ["#a8502e", "#c23a10", "#dba78c", "#d97a48", "#cc4f1d", "#b03408", "#8a2400"],
} as const;
