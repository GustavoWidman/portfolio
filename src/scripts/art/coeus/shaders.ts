import { GLYPH, source } from "./gl";

/** Everything is in units of the model until the last line; `view` is its place in pixels. */
const VIEW = `uniform vec2 size;uniform vec4 view,cam;`;

/** A wall or a lid of a machine: one quad, the characters are cut in the fragment shader. */
const WALL_VERTEX = `
layout(location=0) in vec2 q;layout(location=1) in vec4 A;layout(location=2) in vec4 B;layout(location=3) in vec2 N;
${VIEW}uniform vec4 at[8];uniform float mirror;
out vec2 uv;out float high;flat out int id,face;flat out vec2 span,cells;
void main(){
  id=int(A.x);face=int(A.y);span=A.zw;cells=N;uv=q;
  vec2 g=B.xz;float y=B.y;
  if(face==0){g.x+=q.x*span.x;y+=q.y*span.y;}
  else if(face==1){g.y+=q.x*span.x;y+=q.y*span.y;}
  else g+=q*span;
  vec4 m=at[id];y+=m.y;high=y;
  float r=m.x+g.x*cam.x+g.y*cam.y,d=m.z-g.x*cam.y+g.y*cam.x;
  vec2 p=view.xy+vec2(r,-(y*mirror*cam.z+d*cam.w))*view.z;
  gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0.,1.);
}`;

const WALL_FRAGMENT = `
in vec2 uv;in float high;flat in int id,face;flat in vec2 span,cells;
uniform vec4 load[8],sign[8];uniform vec3 ground,paper,shade,ink,deep,hot;uniform float mirror,time,dark;
out vec4 o;${GLYPH}
float box(vec2 p,vec2 a,vec2 b){vec2 s=step(a,p)*step(p,b);return s.x*s.y;}
void main(){
  if(high<0.)discard;
  vec2 p=uv*span;float tall=sign[id].w,level=load[id].x,heat=load[id].y,away=load[id].z,warm=load[id].w;
  vec2 q=uv;
  if(mirror<0.){float row=floor(high*26.);q.x+=sin(row*2.1+time*.9)*.018*(1.+high*2.);if(q.x<0.||q.x>1.)discard;p.x=q.x*span.x;}
  vec2 g=q*cells,c=floor(g),f=fract(g),dx=dFdx(uv*cells),dy=dFdy(uv*cells);
  bool lid=face==2;
  float grain=hash(c+float(id)*17.+float(face)*5.);
  float light=lid?.93:face==0?.66:.34;
  light+=lid?(c.x/cells.x-c.y/cells.y)*.05:.16*smoothstep(0.,1.3,p.y)-.07;
  light+=(grain-.5)*.13+warm*.07;
  float surface=level*tall+(level>0.&&level<1.?.014*sin(p.x*8.+time*3.+float(id)):0.);
  bool under=!lid&&level>0.&&p.y<surface;
  if(lid&&level>.995)under=true;

  vec3 body=mix(shade,paper,light);
  float mark=glyph(dense(mix(1.02-light*.86,light*.8,dark)),f,dx,dy);
  vec3 c0=mix(body,mix(ink,body,light*(1.-dark)*.32),mark*(lid?.55:.9));

  // The new version is a liquid: rows that lap sideways, densest at the surface.
  float lap=sin(c.y*1.9+time*.8+float(id))*1.4;
  float wave=.5+.5*sin((c.x+lap)*.8+c.y*.6-time*.7);
  float skin=lid?0.:smoothstep(.16,0.,surface-p.y)*step(level,.995);
  float thick=clamp(.42+wave*.26+skin*.4-(lid?.24:0.)+(face==1?.12:0.),0.,1.);
  vec3 bed=mix(body,hot,(lid?.16:.2+skin*.25)+dark*.12);
  vec3 c1=mix(bed,hot*(face==1?.86:1.),glyph(dense(thick),f,dx,dy)*(lid?.75:1.));

  // The front: a sign with the version over rows of drives. Both are sunk into the wall.
  if(face==0&&tall<2.){
    vec2 a=vec2(.1,tall-.42),b=vec2(span.x-.1,tall-.1);
    if(box(p,a,b)>0.){
      float n=max(sign[id].x,sign[id].y)>99.?4.:3.;
      vec2 s=(p-a)/(b-a)*vec2(n+1.,1.)-vec2(.5,0.);float i=floor(s.x);
      float v=p.y<surface?sign[id].y:sign[id].x,k=32.;
      if(i>=0.&&i<n)k=i<1.?118.:48.+mod(floor(v/pow(10.,n-1.-i)+.001),10.);
      vec2 w=dFdx(p)/(b-a)*vec2(n+1.,1.),z=dFdy(p)/(b-a)*vec2(n+1.,1.);
      float t=glyph(k,vec2(fract(s.x),s.y*1.02-.01),w,z);
      c0=mix(deep,mix(paper,ink,dark),t*(1.-away*.55));c1=mix(hot,paper,t);
      if(dark>.5)c1=mix(hot,deep,t);
    }else if(p.y<tall-.5&&p.y>.12&&p.x>.1&&p.x<span.x-.1){
      vec2 s=vec2((p.x-.1)/(span.x-.2)*4.,(p.y-.12)/.155),e=fract(s);float top=floor((tall-.62)/.155);
      if(s.y<top&&box(e,vec2(.07,.14),vec2(.93,.86))>0.){
        float last=step(3.,s.x),t=glyph(last>.5?61.:58.,vec2(fract(e.x*3.),e.y),dFdx(s)*vec2(3.,1.),dFdy(s)*vec2(3.,1.));
        c0=mix(deep,ink,(dark>.5?.55:0.)*t);if(dark<.5)c0=mix(deep,mix(shade,paper,.5),t*.7);
        c1=mix(hot*.72,mix(hot,paper,.7),t*.9);
      }
    }
  }
  vec3 col=under?mix(c0,c1,heat):c0;
  // Edges catch the light.
  vec2 w=fwidth(uv)*1.1;float e=max(step(uv.y,w.y)*(lid?1.:0.),max(step(1.-uv.y,w.y),max(step(uv.x,w.x),step(1.-uv.x,w.x))));
  col=mix(col,under?mix(col,hot,.3*heat):mix(ink,paper,dark>.5?.3:.55+light*.4),e*.7);
  col=mix(col,ground,away*.42);
  float a=1.;
  if(mirror<0.){a=.5*exp(-high*2.3)*(.78+.22*sin(high*70.+.8*sin(time*.6+uv.x*5.)));col=mix(col,ground,.2);}
  o=vec4(col*a,a);
}`;

/** The water: contour lines of the distance to the nearest machine, broken into characters. */
const WATER_VERTEX = `
layout(location=0) in vec2 q;uniform vec2 size;out vec2 px;
void main(){px=vec2(q.x,1.-q.y)*size;gl_Position=vec4(q*2.-1.,0.,1.);}`;

const WATER_FRAGMENT = `
in vec2 px;${VIEW}uniform vec4 at[8],ring[4];uniform vec2 half_[8],cell;uniform vec3 ink;uniform float time,calm;
out vec4 o;${GLYPH}
float reach(vec2 g){
  float sum=0.;
  for(int i=0;i<8;i++){
    vec2 k=g-at[i].xz,l=abs(vec2(k.x*cam.x-k.y*cam.y,k.x*cam.y+k.y*cam.x))-half_[i];
    float d=length(max(l,0.))+min(max(l.x,l.y),0.);
    sum+=at[i].w*exp(-d*4.);
  }
  float f=-log(sum+1e-4)*.25;
  f+=.03*sin(g.x*1.7+time*.5)*sin(g.y*1.3-time*.37);
  for(int i=0;i<4;i++){float d=distance(g,ring[i].xy)-ring[i].z*1.5;f+=ring[i].w*.2*exp(-d*d*9.)*sin(d*11.);}
  return f;
}
vec2 ground(vec2 p){return vec2(p.x-view.x,(view.y-p.y)/cam.w)/view.z;}
void main(){
  vec2 c=floor(px/cell),f=px/cell-c,m=(c+.5)*cell;
  vec2 g=ground(m);float a=reach(g);
  if(a<.04||a>1.25)discard;
  float across=reach(ground(m+vec2(cell.x,0.))),down=reach(ground(m+vec2(0.,cell.y)));
  float gap=.2+.1*step(.3,a),n=floor(a/gap+.4);
  if(floor(down/gap+.4)==n)discard;
  // Only the calm stretches of a line show, the way still water catches light.
  float slope=abs(across-a)/(abs(down-a)+1e-4)*cell.y/cell.x;
  if(slope>.75)discard;
  float code=hash(floor(c/vec2(5.,1.)))<.35?126.:45.;
  float fade=.95*exp(-a*1.7)*smoothstep(1.25,.8,a)*(.75+.25*hash(c+9.));
  float t=glyph(code,vec2(f.x,1.-f.y),vec2(1./cell.x,0.)*dFdx(px.x),vec2(0.,1./cell.y)*abs(dFdy(px.y)))*fade*calm;
  o=vec4(ink*t,t);
}`;

export const WALLS = source(WALL_VERTEX, WALL_FRAGMENT);
export const WATER = source(WATER_VERTEX, WATER_FRAGMENT);
