/**
 * The shaders of the sea.
 *
 * One field describes the water: `rise` moves the lines of characters up and down, `push`
 * says how far the slope there throws the reflection. Every point of the water shows what
 * lies at its own place plus `push`, so small slopes ruffle the reflection, larger ones
 * break it into slivers, and very large ones scatter it over the whole sea. `uScatter`
 * goes from 1 (scattered) to 0 (gathered).
 */
export const RINGS = 12;
export const CLEAR = 6;
/** The river's flat characters, which turn with the line, then what thickens with the light. */
export const WATER_GLYPHS = [".", "-", "~", "="] as const;
export const LIGHT_GLYPHS = [".", "-", "~", "=", "+", "x", "%", "#", "@"] as const;

const FIELD = `
uniform vec2 uSize;
uniform vec4 uDisc; // centre, radius, stretch of the scattered light
uniform vec4 uRing[${RINGS}]; // centre, radius, strength
uniform vec4 uClear[${CLEAR}]; // left, top, right, bottom of the text
uniform float uTime, uScatter, uUnit, uFade;
uniform sampler2D uSky;

// direction, wavelength, reach of its push at rest
const int SWELL = 3;
const int WAVES = 8;
const vec4 WAVE[WAVES] = vec4[WAVES](
  vec4(.40, .92, 560., 6.), vec4(-.52, .85, 370., 6.), vec4(.74, .67, 262., 4.),
  vec4(.05, 1., 131., 12.), vec4(-.11, .99, 83., 11.), vec4(.16, .99, 57., 9.),
  vec4(-.08, 1., 39., 7.), vec4(.13, .99, 26., 5.));

struct Water { float rise; float slope; float swell; float ring; float dip; float face; vec2 push; vec2 chop; };

Water water(vec2 p) {
  Water w = Water(0., 0., 0., 0., 0., 0., vec2(0), vec2(0));
  vec2 q = p / uUnit;
  vec2 chop = vec2(0);
  // Gusts: patches of the water are rough while others lie smooth, and they drift.
  float gust = .5 + .28 * sin(q.x * .0061 - uTime * .23 + 1.3 * sin(q.y * .0083 + uTime * .17))
    + .22 * sin(q.y * .0127 + uTime * .31 + q.x * .0043);
  for (int i = 0; i < WAVES; i++) {
    vec4 v = WAVE[i];
    float k = 6.2832 / v.z;
    float phase = k * dot(v.xy, q) - sqrt(46. * k) * uTime + float(i) * 2.4
      + .6 * sin(q.x * .0052 + float(i) * 1.7);
    float s = sin(phase), c = cos(phase);
    if (i < SWELL) {
      float a = 12. - 2.6 * float(i);
      w.rise += a * s;
      w.slope += a * k * v.x * c;
      w.swell += s * (.5 - .1 * float(i));
      w.push += v.xy * c * v.w * (1. + uScatter * 44.);
    } else {
      chop += v.xy * vec2(1.6, 1.) * c * v.w;
    }
  }
  // A steep face throws the reflection far, so it shows dark water between two slivers.
  float steep = abs(chop.y) / 44.;
  w.push += chop * (mix(.3, 1.1, gust) * (1. + 9. * pow(steep, 3.) * gust) + uScatter * 11.);
  w.chop = chop * uUnit;
  w.face = chop.y / 20. * mix(.55, 1.25, gust);
  w.rise *= uUnit;
  w.push *= uUnit;
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = uRing[i];
    if (r.w <= .002) continue;
    vec2 e = p - r.xy;
    float l = length(e) + 1e-3;
    float width = (16. + r.z * .07) * uUnit;
    float u = (l - r.z) / width;
    if (abs(u) > 3.) continue;
    float env = exp(-u * u * .8) * r.w;
    float s = sin(u * 2.7), c = cos(u * 2.7);
    w.rise += env * c * 9. * uUnit;
    w.slope -= env * s * 20. * uUnit / width * e.x / l;
    w.ring += env * max(0., c);
    w.dip += env * max(0., -c);
    w.push += e / l * env * s * 70. * uUnit;
  }
  return w;
}

float open(vec2 p) {
  float d = 1e4;
  for (int i = 0; i < ${CLEAR}; i++) {
    vec2 e = max(uClear[i].xy - p, p - uClear[i].zw);
    d = min(d, length(max(e, 0.)));
  }
  return smoothstep(12., 130. * uUnit, d);
}

float sky(vec2 p, float lod) {
  vec2 d = (p - uDisc.xy) / uDisc.z;
  d.y /= mix(1., uDisc.w, uScatter);
  return textureLod(uSky, d * .47 + .5, lod).r;
}

/** Light at a point: the reflection, thinner on the faces that turn away, and loose glitter around it. */
float light(vec2 p, Water w) {
  float whole = sky(p + w.push, 1. + uScatter);
  // Scattered, only the few faces that point the right way still catch it.
  whole *= mix(1., smoothstep(mix(-1.15, .15, uScatter), mix(.35, 1.25, uScatter), w.face), mix(.72, 1., uScatter));
  float loose = sky(p + w.push + w.chop * 5.5, 2.) * smoothstep(.1, 1.1, w.face) * .62;
  return max(whole, loose * (1. - uScatter * .5)) * (1. - min(.94, w.dip * 2.2));
}`;

export const GROUND_VERTEX = `#version 300 es
void main() {
  gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.);
}`;

export const GROUND_FRAGMENT = `#version 300 es
precision highp float;
${FIELD}
uniform vec3 uGround, uDeep, uWashed;
uniform float uDpr, uWash;
out vec4 color;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uDpr - gl_FragCoord.y) / uDpr;
  Water w = water(p);
  float lit = light(p, w) * open(p);
  vec3 c = mix(uGround, uDeep, clamp(.5 - w.swell * .5, 0., 1.));
  c = mix(c, uWashed, lit * uWash);
  float a = smoothstep(0., uFade, p.y);
  color = vec4(c * a, a);
}`;

export const GLYPH_VERTEX = `#version 300 es
precision highp float;
${FIELD}
uniform vec2 uCell;
uniform int uCols;
uniform vec3 uLine, uFaint, uGlint, uEmber;
uniform float uBox;
out vec2 vAt;
out vec4 vInk;
flat out float vGlyph;
void main() {
  int column = gl_InstanceID % uCols, row = gl_InstanceID / uCols;
  // Between two lines of water lies one that only shows in the light.
  bool between = (row & 1) == 1;
  vec2 p = vec2(float(column) + (between ? .5 : 0.), float(row) * .5) * uCell;
  float k = float(row);
  Water w = water(p);
  p.y += w.rise;
  float free = open(p);
  float lit = light(p, water(p)) * free;
  lit = lit * (1. + .35 * uScatter);

  float run = sin(p.x * .012 / uUnit - uTime * (.34 + .05 * sin(k * 1.7)) + k * 2.4)
    + .6 * sin(p.x * .031 / uUnit + uTime * .23 + k * 1.1);
  float crest = clamp(.5 + w.swell * .75, 0., 1.);
  float line = between ? 0. : clamp(run * 1.1 + .1 + crest * 1.1 - (1. - free) * 2.6, 0., 1.);
  line *= mix(.34, 1., crest * crest) * free;
  line = max(line, between ? 0. : min(1., w.ring * 1.3) * free);

  float glyph;
  if (lit > .07) {
    glyph = ${WATER_GLYPHS.length}. + floor(clamp(lit * 1.02, 0., .999) * ${LIGHT_GLYPHS.length}.);
    vInk = vec4(mix(uEmber, uGlint, smoothstep(.1, .62, lit)), clamp(.35 + lit * 1.1, 0., 1.));
  } else {
    glyph = line < .16 ? 0. : crest > .74 || w.ring > .3 ? 2. : run > 1.05 ? 3. : 1.;
    vInk = vec4(mix(uFaint, uLine, min(1., smoothstep(.35, .95, crest) + w.ring)), line);
  }
  vInk.a *= smoothstep(0., uFade, p.y);
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vGlyph = glyph;
  vAt = corner;
  vec2 along = normalize(vec2(1., w.slope));
  vec2 off = (corner - .5) * uBox;
  vec2 at = (p + along * off.x + vec2(-along.y, along.x) * off.y) / uSize * 2. - 1.;
  gl_Position = vInk.a < .03 ? vec4(2., 2., 2., 1.) : vec4(at.x, -at.y, 0., 1.);
}`;

export const GLYPH_FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D uAtlas;
uniform float uCount;
in vec2 vAt;
in vec4 vInk;
flat in float vGlyph;
out vec4 color;
void main() {
  float a = texture(uAtlas, vec2((vGlyph + vAt.x) / uCount, vAt.y)).r * vInk.a;
  color = vec4(vInk.rgb * a, a);
}`;

/** Columns and rows of the salmon's own small grid. */
export const FISH = [32, 7] as const;
/** Drops thrown up where the salmon leaves the water, and where it comes back to it. */
export const DROPS = [30, 96] as const;

/**
 * The salmon in the air: a spindle that follows its nose along the curve of a leap, drawn in
 * characters that sit on the body instead of on the water. `uNose` is how far its nose is on
 * the curve, which is out of the water between 0 and 1; what is under it is not seen.
 */
export const FISH_VERTEX = `#version 300 es
precision highp float;
uniform vec2 uSize, uFrom, uBend, uTo;
uniform float uNose, uLength, uTime, uBox;
uniform vec3 uSalmon;
out vec2 vAt;
out vec4 vInk;
flat out float vGlyph;
vec2 path(float t) { return mix(mix(uFrom, uBend, t), mix(uBend, uTo, t), t); }
vec2 way(float t) { return 2. * mix(uBend - uFrom, uTo - uBend, t); }
void main() {
  float u = (float(gl_InstanceID % ${FISH[0]}) + .5) / ${FISH[0]}.;
  float v = float(gl_InstanceID / ${FISH[0]}) - ${(FISH[1] - 1) / 2}.;
  // The curve is quicker at its ends than at its top, and the body as long everywhere.
  float back = u * uLength;
  float t = uNose - back / length(way(uNose));
  t = uNose - back / length(way((uNose + t) * .5));
  vec2 ahead = normalize(way(t));
  vec2 side = vec2(-ahead.y, ahead.x);
  float swing = sin(u * 5. - uTime * 15.) * (.008 + .07 * u * u) * uLength;
  vec2 spine = path(t) + side * swing;

  // Half width along the body: a blunt head, the back, a thin stalk, the open tail.
  float body = .085 * sin(3.1416 * pow(min(u / .9, 1.), .64));
  float tail = .085 * smoothstep(.86, 1., u);
  float fins = .06 * smoothstep(.27, .3, u) * (1. - smoothstep(.31, .4, u));
  float across = v * uBox * .56;
  float wide = max(max(body, .012), tail) * uLength;
  float inside = wide - abs(across);
  float fin = wide + fins * uLength - abs(across);
  bool solid = inside > -uBox * .2;
  float deep = clamp(inside / (wide + .01), 0., 1.);
  vInk = vec4(uSalmon, solid ? mix(.78, 1., deep) : fin > 0. && fins > .004 ? .6 : 0.);
  vInk.a *= smoothstep(-.01, .015, t) * (1. - smoothstep(.985, 1.01, t));
  vGlyph = solid ? ${WATER_GLYPHS.length}. + (deep > .8 ? 8. : deep > .3 ? 7. : 5.) : 1.;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vAt = corner;
  vec2 off = (corner - .5) * uBox;
  vec2 at = (spine + side * across + ahead * off.x + side * off.y) / uSize * 2. - 1.;
  gl_Position = vInk.a < .03 ? vec4(2., 2., 2., 1.) : vec4(at.x, -at.y, 0., 1.);
}`;

/**
 * The water it throws up. Every drop is a character that flies on its own and turns as it
 * falls: bright over the dark water, and dark where it is seen against the reflection.
 */
export const DROPS_VERTEX = `#version 300 es
precision highp float;
${FIELD}
uniform vec4 uBurst[${DROPS.length}]; // place, seconds since, height it goes to
uniform vec2 uLean; // the way the salmon goes, and what pulls the drops down
uniform float uBox;
uniform vec3 uLine, uGlint, uDeep;
out vec2 vAt;
out vec4 vInk;
flat out float vGlyph;
float chance(float i, float k) { return fract(sin(i * 12.9898 + k * 78.233) * 43758.5453); }
void main() {
  vec4 burst = uBurst[gl_InstanceID < ${DROPS[0]} ? 0 : 1];
  float i = float(gl_InstanceID), pull = uLean.y;
  float aside = chance(i, 1.) + chance(i, 2.) - 1.;
  float high = burst.w * mix(.1, 1., chance(i, 3.) * (1. - .55 * abs(aside)));
  vec2 v = vec2((aside * .8 + uLean.x * .12) * sqrt(pull * burst.w * .5), -sqrt(2. * pull * high));
  float age = burst.z - chance(i, 4.) * .1;
  float left = 1. + age * pull / (2. * v.y); // of its time in the air
  vec2 p = burst.xy + vec2(aside * .2 * burst.w, 0.) + v * age + vec2(0., .5 * pull * age * age);
  v.y += pull * age;
  bool dark = light(p, water(p)) * open(p) > .2;
  float pick = chance(i, 5.);
  vGlyph = dark ? ${WATER_GLYPHS.length + 5}. + floor(pick * 3.99)
    : pick < .3 ? 0. : pick < .6 ? 1. : pick < .75 ? 3. : ${WATER_GLYPHS.length + 4}.;
  vInk = vec4(dark ? uDeep : mix(uLine, uGlint, step(.5, chance(i, 6.))), smoothstep(0., .2, left));
  if (age < 0. || left < 0.) vInk.a = 0.;
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vAt = corner;
  vec2 along = normalize(v + vec2(1e-3, 0.));
  vec2 off = (corner - .5) * uBox;
  vec2 at = (p + along * off.x + vec2(-along.y, along.x) * off.y) / uSize * 2. - 1.;
  gl_Position = vInk.a < .03 ? vec4(2., 2., 2., 1.) : vec4(at.x, -at.y, 0., 1.);
}`;
