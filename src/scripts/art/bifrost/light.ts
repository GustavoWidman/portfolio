/**
 * The mark bifrost burns into the ground, and the light that stands on it, as ink for the press.
 * A length of 1 is the radius of the innermost ring; the ground is seen from the side, so its
 * circles are flat.
 */
export const LIGHT = `
uniform float time;
uniform vec3 place;   // middle of the mark in samples, and the length of a sample
uniform vec4 beam;    // how high its lower end is, how wide it is, where it starts to fade, over how much
uniform vec2 heat;    // how far from the middle the mark glows, and how many sparks fly
const float FLAT=.27,TURN=6.2831853;
// Ink per material: six colours, white, and what is burnt.
float votes[8];
void prepare(ivec2 at){for(int i=0;i<8;i++)votes[i]=0.;}
float put(float v,int m){if(v<=.02)return 0.;votes[m]+=v+.01;return v;}
float near(float r,float at,float wide){return 1.-smoothstep(wide,wide+.05,abs(r-at));}
float braid(float r,float a,float way){return 1.-smoothstep(.045,.1,abs(r-1.8-.38*sin(a*9.+way)));}

// Light that runs down along s: streaks across t from -1 to 1, white in the middle.
float stream(float s,float t,out int m){
  float a=abs(t),run=s+time*2.6;m=0;if(a>1.25)return 0.;
  float streak=noise(vec2(run*.8+40.,t*7.+7.))*.55+noise(vec2(run*1.5+31.,t*19.+94.))*.55;
  float fine=noise(vec2(run*4.5+9.,t*34.+61.));
  float body=mix(1.25,.55,smoothstep(0.,.9,a))
    *(1.-smoothstep(.86,1.22,a+.22*noise(vec2(run*1.7,t>0.?3.5:8.5))));
  float v=body*(.18+.95*smoothstep(.36,.78,streak))*mix(.72,1.15,fine);
  if(a<.2+.1*noise(vec2(run*2.,4.5))&&v>.34){m=6;return v*1.1;}
  float hue=t*.5+.5+.13*sin(s*1.2+t*2.+time*.35)+.1*(noise(vec2(run*1.1+2.,t*5.+40.))-.5);
  m=int(clamp(floor(hue*6.),0.,5.));return v;
}

float ink(vec2 p){
  vec2 q=(p-place.xy)*place.z;float x=q.x,s=q.y;int m;
  if(beam.y>0.){
    // It stands on the ground in a curve, and is torn where it does not reach it.
    float low=-.16*sqrt(max(0.,1.-x*x*1.1))+beam.x*(1.+.5*noise(vec2(x*7.+20.,3.5))+.2*noise(vec2(x*26.+50.,8.5)));
    if(s>low){
      float wide=(.72+.34*exp(-max(s,0.)*3.2)+.03*s)*beam.y;
      float v=stream(-s*.9,x/wide,m)*(1.-smoothstep(beam.z,beam.z+beam.w,s));
      if(v>.02)return put(v,m);
    }
  }
  float d=s/FLAT,r=length(vec2(x,d));
  if(r<4.2){
    float a=atan(d,x),spin=time*.06;
    float v=max(max(max(near(r,1.1,.035),near(r,1.28,.02)),max(near(r,2.3,.04),near(r,2.48,.02))),
      max(near(r,3.25,.03),max(braid(r,a+spin,0.),braid(r,a+spin,TURN/2.))));
    if(r>2.62&&r<3.1)v=max(v,.8-.8*smoothstep(.16,.3,abs(fract((a/TURN-spin*.12)*36.)-.5)*2.));
    v*=mix(.3,1.,1.-smoothstep(.9,3.9,r));
    float edge=heat.x-r;
    if(edge<0.)return v>.1?put(v*.62,7):0.;
    if(v>=.12){
      v=min(1.,v*(1.+.9*exp(-edge*3.)));
      return r<1.5?put(v,6):put(v,int(mod(floor((a/TURN+1.)*12.),6.)));
    }
    float glow=noise(vec2(x*5.+70.,d*5.+20.))*(1.-smoothstep(1.4,4.2,r))*.3;
    if(glow>.14)return put(glow,7);
  }
  if(heat.y>0.&&s>.03){
    // Thrown up from the foot.
    float a=atan(s+.02,x),far=length(vec2(x,s*1.3));if(far>2.5)return 0.;
    float v=smoothstep(.62,.86,noise(vec2(a*26.+4.,time*2.2-far*1.4)))
      *(1.-smoothstep(.7,2.4,far+noise(vec2(a*26.+80.,9.5))*.9))*.9*heat.y;
    if(v>.1)return put(v,int(noise(vec2(a*13.+6.,33.5))*5.99));
  }
  return 0.;
}

int tone(float mean){
  int m=-1;float most=0.;
  for(int i=0;i<8;i++)if(votes[i]>most){most=votes[i];m=i;}
  return m<6?(m<0?-1:m*2+(mean>.42?1:0)):m+6;
}`;

/** The colours of the bridge, each dim and bright, then white and burnt, for either theme. */
export const COLOURS = {
  dark: [
    ["#c94f5c", "#ff7f88"],
    ["#c97a35", "#ffb066"],
    ["#b9a23f", "#ffe27a"],
    ["#3fa07c", "#76e8bb"],
    ["#3f86cf", "#7cc4ff"],
    ["#8a63cf", "#c5a2ff"],
  ],
  light: [
    ["#dd8089", "#c22f41"],
    ["#dd9a5c", "#b95f10"],
    ["#c9ae45", "#8f7100"],
    ["#5fb193", "#13795a"],
    ["#74a3d8", "#1c61b4"],
    ["#a58bd8", "#6a3dbb"],
  ],
} as const;
