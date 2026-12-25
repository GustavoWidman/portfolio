/**
 * Three passes. `SCENE` traces the board and the pieces at two by three samples per
 * character cell, `CELLS` picks for each cell the character whose own shape is closest to
 * its samples, and `INK` prints the characters from the glyph sheet.
 *
 * A shader is shipped as it is written, so the notes are out here and the text is tight.
 */
export const MAX_PIECES = 10;
export const GLYPHS = " .,:;'`-~_\"^/\\|()<>!+=*ivxoXO0%&#8@$";
/** The first glyphs are the only ones the board uses. */
export const QUIET = 9;

export const FULL = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`;

/**
 * The scene, in squares of the board: x along the files, y up, z up the ranks. A sample holds
 * how much ink it wants, whose it is (0.25 board, 0.5 white, 0.75 black), salmon, presence.
 *
 * - `uPos` is x, lift, z and the kind of a piece (1 to 6: pawn, rook, knight, bishop, queen,
 *   king); `uTurn` its tilt, the direction it fell in x and z, and whether it is black; `uInk`
 *   its presence and how salmon it is. `uView` and `uSample` are in device pixels.
 * - `piece` is the distance to a piece standing at the origin: discs, ellipsoids and `stem`s
 *   (a foot that flares into a shaft) turned around the axis, and for the knight an outline
 *   (`horse`) cut out of a board and rounded.
 * - `upright` turns a vector into the frame of a fallen piece, `shade` is the soft shadow of a
 *   capsule, which is all the shadow a piece needs at this size.
 * - A ray that only just misses a piece draws its contour.
 */
export const SCENE = `#version 300 es
precision highp float;
uniform vec2 uSample;
uniform vec3 uView;
uniform vec3 uEye,uRight,uUp,uAhead;
uniform vec4 uPos[${MAX_PIECES}];
uniform vec4 uTurn[${MAX_PIECES}];
uniform vec2 uInk[${MAX_PIECES}];
uniform int uCount,uMarks,uRings;
uniform float uMark,uFocus,uFrom,uDark,uLine,uShow,uTime;
out vec4 o;
const vec3 L=normalize(vec3(-.62,.78,-.36));
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
float ell(vec2 p,vec2 r){float k=length(p/r);return k*(k-1.)/max(length(p/(r*r)),1e-4);}
float box(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
float stem(vec2 q,float a,float b,float r,float s,float f){
float t=clamp((q.y-a)/(b-a),0.,1.);
return max((q.x-mix(r,s,t)-f*pow(1.-t,3.))*.85,abs(q.y-(a+b)*.5)-(b-a)*.5);}
float horse(vec2 p){
const vec2 v[16]=vec2[16](vec2(-.2,.14),vec2(-.22,.36),vec2(-.26,.6),vec2(-.21,.86),vec2(-.1,1.02),vec2(-.03,1.17),
vec2(.05,1.03),vec2(.17,.96),vec2(.39,.79),vec2(.41,.69),vec2(.32,.61),vec2(.17,.7),vec2(.04,.65),vec2(.06,.5),vec2(.16,.32),vec2(.2,.14));
float d=dot(p-v[0],p-v[0]),s=1.;
for(int i=0,j=15;i<16;j=i,i++){
vec2 e=v[j]-v[i],w=p-v[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);
d=min(d,dot(b,b));
bvec3 c=bvec3(p.y>=v[i].y,p.y<v[j].y,e.x*w.y>e.y*w.x);
if(all(c)||all(not(c)))s=-s;}
return s*sqrt(d);}
const float H[7]=float[7](0.,.8,.92,1.2,1.18,1.4,1.7);
float piece(vec3 p,int k){
vec2 q=vec2(length(p.xz),p.y);
float big=k==1?.84:k<4?.95:1.04;
float d=box(q-vec2(0,.055),vec2(.31*big,.03))-.025;
d=min(d,ell(q-vec2(0,.13),vec2(.265*big,.055)));
if(k==1){
d=min(d,stem(q,.1,.52,.1,.075,.12));
d=min(d,ell(q-vec2(0,.5),vec2(.16,.035)));
return min(d,length(q-vec2(0,.65))-.16);}
if(k==2){
d=min(d,stem(q,.1,.7,.17,.155,.1));
d=min(d,box(q-vec2(0,.66),vec2(.19,.012))-.015);
float t=max(box(q-vec2(0,.8),vec2(.22,.11))-.012,-box(q-vec2(0,.93),vec2(.13,.12)));
float a=mod(atan(p.z,p.x)+.4,1.0472)-.5236;
return min(d,max(t,-max(abs(a)*q.x-.05,.8-q.y)));}
if(k==3){
float w=.085+.05*smoothstep(.9,.25,p.y)-.045*smoothstep(.1,.4,p.x);
vec2 h=vec2(horse(p.xy),abs(p.z)-w);
d=min(d,min(max(h.x,h.y),0.)+length(max(h,0.))-.035);
return max(d,.035-length(vec3(p.x-.1,p.y-.87,abs(p.z)-w-.03)));}
if(k==4){
d=min(d,stem(q,.1,.76,.1,.07,.13));
d=min(d,ell(q-vec2(0,.7),vec2(.165,.035)));
d=min(d,ell(q-vec2(0,.77),vec2(.12,.03)));
float m=ell(q-vec2(0,.93),vec2(.15,.2));
vec2 c=vec2(p.x*.8+p.y*.6-.62,p.y*.8-p.x*.6-.76);
m=max(m,-max(abs(c.x)-.022,-c.y));
return min(min(d,m),length(q-vec2(0,1.14))-.045);}
if(k==5){
d=min(d,stem(q,.1,.95,.12,.08,.14));
d=min(d,ell(q-vec2(0,.9),vec2(.18,.035)));
d=min(d,ell(q-vec2(0,.97),vec2(.13,.03)));
float t=clamp((q.y-.95)/.3,0.,1.);
float c=max((q.x-.1-.12*t*t)*.8,abs(q.y-1.1)-.15);
float a=mod(atan(p.z,p.x),.7854)-.3927;
c=max(c,-(length(vec2(a*.22,q.y-1.27))-.055));
d=min(d,min(c,ell(q-vec2(0,1.24),vec2(.15,.08))));
return min(d,length(q-vec2(0,1.34))-.05);}
d=min(d,stem(q,.1,1.02,.13,.09,.14));
d=min(d,ell(q-vec2(0,.96),vec2(.19,.035)));
d=min(d,ell(q-vec2(0,1.03),vec2(.14,.03)));
float t=clamp((q.y-1.02)/.26,0.,1.);
d=min(d,max((q.x-.1-.09*t)*.85,abs(q.y-1.15)-.13));
d=min(d,ell(q-vec2(0,1.28),vec2(.17,.06)));
d=min(d,max(box(p.xy-vec2(0,1.48),vec2(.04,.17)),abs(p.z)-.04)-.012);
return min(d,max(box(p.xy-vec2(0,1.52),vec2(.13,.04)),abs(p.z)-.04)-.012);}
vec3 upright(vec3 v,vec4 t){
if(t.x==0.)return v;
vec2 d=t.yz;float c=cos(t.x),s=sin(t.x),along=dot(v.xz,d);
float a=along*c-v.y*s,y=along*s+v.y*c;
return vec3(v.x+d.x*(a-along),y,v.z+d.y*(a-along));}
float shade(vec3 p,vec3 a,vec3 b,float r){
vec3 e=b-a,q=p-a;float qd=dot(q,L),de=dot(L,e),ee=dot(e,e),qe=dot(q,e);
vec2 h=vec2(-qd*ee+de*qe,qe-qd*de)/(ee-de*de);
h=vec2(max(h.x,1e-3),clamp(h.y,0.,1.));
return smoothstep(0.,1.,3.5*(length(a+e*h.y-p-L*h.x)-r)/h.x+.5);}
void main(){
vec2 s=(gl_FragCoord.xy*uSample-uView.yz)/uView.x;
vec3 dir=normalize(uAhead+uRight*s.x+uUp*s.y);
vec2 cell=floor(gl_FragCoord.xy/vec2(2,3));
float grain=hash(cell);
o=vec4(0);
float best=1e9,t=-uEye.y/dir.y;
vec3 g=uEye+dir*t;
float reach=smoothstep(-1.5,.35,g.x)*smoothstep(-1.05,.25,g.z);
if(g.x<5.&&g.z<5.&&reach>0.){
vec2 sq=floor(g.xz),in_=g.xz-sq-.5;
int id=int(sq.x)+int(sq.y)*5;bool here=sq.x>=0.&&sq.y>=0.;
bool black=mod(sq.x+sq.y,2.)<.5;
float light=1.,close=1.;
for(int i=0;i<uCount;i++){
vec4 p=uPos[i],n=uTurn[i];float a=uInk[i].x;if(a<.02)continue;
float h=H[int(p.w)];
vec3 foot=vec3(p.x,p.y+.12,p.z),top=vec3(p.x,p.y+h-.16,p.z);
if(n.x>0.){vec3 d=vec3(n.y,0,n.z);foot+=d*.2*sin(n.x);top=vec3(p.x,p.y,p.z)+d*(.3+sin(n.x)*(h-.2))+vec3(0,max(.14,cos(n.x)*h),0);}
light=min(light,mix(1.,shade(vec3(g.x,0,g.z),foot,top,.17),a));
close=min(close,1.-a*.75*smoothstep(.46,.26,length(g.xz-foot.xz))/(1.+p.y*9.));}
light=min(light,close);
float swell=sin(g.x*1.3+g.z*.7+uTime*.5)*sin(g.z*1.7-g.x*.5-uTime*.37);
float ink=uDark>.5?(black?0.:.3+.1*swell)*mix(.15,1.,light):(black?.24+.1*swell:0.)+.42*(1.-light);
float d=length(in_);
if(here&&((uMarks>>id)&1)==1)ink=mix(ink,1.,uMark*smoothstep(.15,.11,d));
if(here&&((uRings>>id)&1)==1)ink=mix(ink,1.,uMark*smoothstep(.05,.02,abs(d-.42)));
float edge=max(abs(in_.x),abs(in_.y));
if(here&&float(id)==uFrom)ink=mix(ink,.75,uMark*smoothstep(.41,.45,edge));
float salmon=0.;
if(here&&float(id)==uFocus&&edge>.45){ink=.55;salmon=1.;}
float born=smoothstep(0.,.3,uShow*1.5-grain*.35-(5.-g.x+5.-g.z)*.07);
o=vec4(ink,.25,salmon,reach*born);
best=t;
}
float side=(5.-uEye.x)/dir.x;vec3 e=uEye+dir*side;
if(side>0.&&side<best&&e.y<=0.&&e.y>-.2&&e.z<5.&&e.z>-1.05){
float born=smoothstep(0.,.3,uShow*1.5-grain*.35-(5.-e.z)*.07);
o=vec4(uDark>.5?.3:.62,.25,0,smoothstep(-1.05,.25,e.z)*born);best=side;}
for(int i=0;i<uCount;i++){
float a=uInk[i].x;
if(a<=hash(cell+float(i)*7.))continue;
int k=int(uPos[i].w);vec4 n=uTurn[i];
vec3 pivot=vec3(n.y,0,n.z)*.32;
vec3 ro=upright(uEye-uPos[i].xyz-pivot,n)+pivot,rd=upright(dir,n);
if(k==3){mat2 m=mat2(-.94,.34,-.34,-.94);ro.xz=m*ro.xz;rd.xz=m*rd.xz;}
float h=H[k]*.5;vec3 c=ro-vec3(0,h,0);
float b=dot(c,rd),q=b*b-dot(c,c)+h*h+.14;
if(q<0.)continue;
q=sqrt(q);float at=-b-q,end=min(-b+q,best),near=1.,where=0.;
for(int j=0;j<56&&at<end;j++){
vec3 p=ro+rd*at;float d=piece(p,k);
if(d<near){near=d;where=at;}
if(d<.004){
vec2 u=vec2(.006,-.006);
vec3 m=normalize(u.xyy*piece(p+u.xyy,k)+u.yyx*piece(p+u.yyx,k)+u.yxy*piece(p+u.yxy,k)+u.xxx*piece(p+u.xxx,k));
vec3 l=upright(L,n);if(k==3)l.xz=mat2(-.94,.34,-.34,-.94)*l.xz;
float face=max(0.,-dot(m,rd)),lit=dot(m,l)*.5+.5;
lit*=lit*mix(.62,1.,smoothstep(0.,.4,p.y));
float rim=pow(1.-face,3.),gloss=pow(max(0.,dot(reflect(rd,m),l)),14.);
float lum=n.w>.5?.03+(uDark>.5?.5:.85)*lit+.4*gloss:.3+.85*lit;
float ink=uDark>.5?max(lum*.98,n.w>.5?rim*.75:.2):1.-lum+rim*(n.w>.5?.2:.5);
o=vec4(clamp(ink,.08,1.),n.w>.5?.75:.5,uInk[i].y,1);best=at;where=-1.;break;}
at+=d*.9;}
if(where>0.&&near<uLine)o=vec4(n.w>.5&&uDark<.5?.8:uDark>.5&&n.w<.5?.6:.95,n.w>.5?.75:.5,uInk[i].y,1);
}
}`;

export const CELLS = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform vec3 uShape[${GLYPHS.length * 2}];
out vec4 o;
void main(){
ivec2 c=ivec2(gl_FragCoord.xy)*ivec2(2,3);
vec3 a=vec3(0),b=vec3(0),board=vec3(0);float n=0.,seen=0.,salmon=0.,side=0.;
for(int y=0;y<3;y++)for(int x=0;x<2;x++){
vec4 s=texelFetch(uScene,c+ivec2(x,2-y),0);
float v=s.r*step(.004,s.a);
if(x==0)a[y]=v;else b[y]=v;
if(s.g>.4){n++;side=max(side,s.g);salmon=max(salmon,s.b);}
else{seen=max(seen,s.a);board.x=max(board.x,s.b);}}
bool body=n>1.;
if(body){a=pow(a,vec3(1.15));b=pow(b,vec3(1.15));}
int pick=0;float best=1e9;
int last=body||board.x>.5?${GLYPHS.length}:${QUIET};
for(int i=0;i<last;i++){
vec3 p=a-uShape[i*2],q=b-uShape[i*2+1];float d=dot(p,p)+dot(q,q);
if(d<best){best=d;pick=i;}}
float ink=dot(a+b,vec3(1./6.));
o=body?vec4(float(pick)/255.,side,salmon,1):vec4(float(pick)/255.,ink>.62?.35:.25,board.x,seen);
}`;

export const INK = `#version 300 es
precision highp float;
uniform sampler2D uCells,uSheet;
uniform vec2 uCell;uniform float uTall;
uniform vec3 uBoard,uDeep,uWhite,uBlack,uSalmon;
out vec4 o;
void main(){
vec2 p=vec2(gl_FragCoord.x,uTall-gl_FragCoord.y),c=floor(p/uCell);
ivec2 size=textureSize(uCells,0);
vec4 s=texelFetch(uCells,ivec2(c.x,float(size.y)-1.-c.y),0);
int g=int(s.r*255.+.5);
vec2 q=p-c*uCell;
float k=texelFetch(uSheet,ivec2(float(g)*uCell.x+q.x,q.y+(s.g>.7?uCell.y:0.)),0).a*s.a;
vec3 ink=s.g>.7?uBlack:s.g>.4?uWhite:s.g>.3?uDeep:uBoard;
o=vec4(mix(ink,uSalmon,s.b)*k,k);
}`;
