/**
 * What the sea reflects, as a small square texture of brightness: tonight's moon, or the sun.
 *
 * The moon has its real phase, and the tilt it has standing low over são paulo: waxing it
 * sets in the west, waning it rises in the east. Positions are truncated series, good to
 * about a degree. Its seas and craters sit at their real latitudes and longitudes.
 */
import { clamp, smoothstep } from "../clock";
import type { Breathe } from "../spare";

const RAD = Math.PI / 180;
const LATITUDE = -23.55 * RAD;
const ALTITUDE = 12 * RAD;
export const DISC = 160;
/** Part of the texture's half width that the disc fills; the rest is empty water. */
const DISC_FILL = 0.94;

interface Moon {
  /** Angle from "up" to the moon's north, in radians. */
  tilt: number;
  /** Direction of the sun seen from the moon: x to its east limb, y north, z towards us. */
  sun: readonly [number, number, number];
  /** Lit part of the disc, 0 to 1. */
  lit: number;
}

function moonAt(date: number): Moon {
  const d = date / 864e5 - 10957.5;
  const s = (x: number): number => Math.sin(x * RAD);
  const g = 357.529 + 0.98560028 * d;
  const sun = 280.459 + 0.98564736 * d + 1.915 * s(g) + 0.02 * s(2 * g);
  const m = 134.963 + 13.064993 * d;
  const f = 93.272 + 13.22935 * d;
  const e = 297.85 + 12.190749 * d;
  const far =
    6.289 * s(m) +
    1.274 * s(2 * e - m) +
    0.658 * s(2 * e) +
    0.214 * s(2 * m) -
    0.186 * s(g) -
    0.114 * s(2 * f);
  const lon = (218.316 + 13.176396 * d + far) * RAD;
  const lat = 5.128 * s(f) * RAD;
  const ecliptic = 23.439 * RAD;
  const dec = Math.asin(
    Math.sin(lat) * Math.cos(ecliptic) + Math.cos(lat) * Math.sin(ecliptic) * Math.sin(lon),
  );
  const away = lon - sun * RAD;
  const waxing = Math.sin(away) > 0 ? 1 : -1;
  const up =
    (Math.sin(ALTITUDE) - Math.sin(LATITUDE) * Math.sin(dec)) /
    (Math.cos(LATITUDE) * Math.cos(dec));
  const hour = waxing * Math.acos(clamp(up, -1, 1));
  const parallactic = Math.atan2(
    Math.sin(hour),
    Math.tan(LATITUDE) * Math.cos(dec) - Math.sin(dec) * Math.cos(hour),
  );
  return {
    tilt: -Math.atan(Math.cos(lon) * Math.tan(ecliptic)) - parallactic,
    sun: [Math.sin(away) * Math.cos(lat), -Math.sin(lat), -Math.cos(away) * Math.cos(lat)],
    lit: (1 - Math.cos(away) * Math.cos(lat)) / 2,
  };
}

/** Latitude, longitude, half height and half width in degrees, and depth of each sea. */
const SEAS = [
  [35, -17, 18, 19, 1],
  [28, 18, 11, 12, 0.95],
  [9, 30, 12, 16, 1],
  [17, 59, 7.5, 10, 1],
  [-5, 51, 14, 9, 0.85],
  [-15, 35, 6, 6, 0.8],
  [-20, -15, 11, 13, 0.85],
  [-24, -39, 7, 8, 0.95],
  [18, -55, 22, 15, 0.92],
  [-4, -46, 14, 14, 0.8],
  [7, -28, 12, 12, 0.7],
  [57, -2, 4, 30, 0.6],
] as const;
/** Bright craters: latitude, longitude, radius. */
const CRATERS = [
  [-43, -11, 9],
  [9.6, -20, 5],
  [8, -38, 4],
  [24, -47, 4],
] as const;

/** Brightness of the ground at a point of the near side, y north. */
function ground(x: number, y: number, z: number): number {
  const lat = Math.asin(clamp(y, -1, 1)) / RAD;
  const lon = Math.atan2(x, z) / RAD;
  const ragged = 0.09 * Math.sin(lat * 0.23 + lon * 0.12) + 0.07 * Math.sin(lon * 0.3 - lat * 0.16);
  let dark = 0;
  for (const [la, lo, h, w, depth] of SEAS) {
    const r = Math.hypot(((lon - lo) * Math.cos(lat * RAD)) / w, (lat - la) / h);
    dark += (1 - dark) * depth * (1 - smoothstep(0.35, 1.4, r + ragged));
  }
  for (const [la, lo, r] of CRATERS) {
    dark -= 1 - smoothstep(r * 0.4, r * 1.3, Math.hypot((lon - lo) * Math.cos(la * RAD), lat - la));
  }
  return 1 - 0.42 * clamp(dark);
}

type Shade = (x: number, y: number, z: number) => number;
async function disc(shade: Shade, breathe: Breathe): Promise<Uint8Array> {
  const out = new Uint8Array(DISC * DISC);
  const edge = 2 / (DISC * DISC_FILL);
  for (let i = 0; i < out.length; i++) {
    if (i % DISC === 0) await breathe();
    let x = (((i % DISC) + 0.5) / DISC - 0.5) * (2 / DISC_FILL);
    let y = ((Math.floor(i / DISC) + 0.5) / DISC - 0.5) * (2 / DISC_FILL);
    const r = Math.hypot(x, y);
    const cover = 1 - smoothstep(1 - edge * 1.5, 1 + edge * 1.5, r);
    if (!cover) continue;
    const inside = Math.min(1, 0.995 / Math.max(r, 1e-6));
    x *= inside;
    y *= inside;
    out[i] = 255 * cover * clamp(shade(x, y, Math.sqrt(1 - x * x - y * y)));
  }
  return out;
}

/** The moon as water shows it: a mirror image, its top at the bottom. Rows run down the page. */
export function moonDisc(date: number, breathe: Breathe): Promise<Uint8Array> {
  const { tilt, sun, lit } = moonAt(date);
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  // The night side is lit by the earth, most of all around the new moon.
  const earth = 0.1 + 0.24 * (1 - lit) ** 2;
  return disc((right, up, z) => {
    const x = c * right + s * up;
    const y = c * up - s * right;
    const light = smoothstep(-0.04, 0.3, x * sun[0] + y * sun[1] + z * sun[2]);
    return ground(x, y, z) * (earth + (1 - earth) * light);
  }, breathe);
}

export function sunDisc(breathe: Breathe): Promise<Uint8Array> {
  return disc((_x, _y, z) => 0.86 + 0.14 * z, breathe);
}
