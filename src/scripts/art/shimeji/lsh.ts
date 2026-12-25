/**
 * LSH-256-256, one of the hash functions of the Korean standard KS X 3262, for short
 * messages. Same construction and names as https://github.com/GustavoWidman/shimeji.
 */
const STEPS = 26;
const BLOCK = 128;
const ROTATIONS = [
  [29, 1],
  [5, 17],
] as const;
const GAMMA = [0, 8, 16, 24, 24, 16, 8, 0];
const TAU = [3, 2, 0, 1, 7, 4, 5, 6];
const SIGMA = [6, 4, 5, 7, 12, 15, 14, 13, 2, 0, 1, 3, 8, 11, 10, 9];
const IV = [
  0x46a10f1f, 0xfddce486, 0xb41443a8, 0x198e6b9d, 0x3304388d, 0xb0f5a3c7, 0xb36061c4, 0x7adbd553,
  0x105d5378, 0x2f74de54, 0x5c2f2d95, 0xf2553fbe, 0x8051357a, 0x138668c8, 0x47aa4484, 0xe01afb41,
];

const rotl = (x: number, n: number): number => (x << n) | (x >>> ((32 - n) & 31));

function compress(cv: number[], block: DataView): number[] {
  let older = Array.from({ length: 16 }, (_, k) => block.getInt32(4 * k, true));
  let newer = Array.from({ length: 16 }, (_, k) => block.getInt32(64 + 4 * k, true));
  const constant = [
    0x917caf90, 0x6c1b10a2, 0x6f352943, 0xcf778243, 0x2ceb7472, 0x29e96ff2, 0x8a9ba428, 0x2eeb2642,
  ];
  let state = cv;
  for (let step = 0; step < STEPS; step++) {
    const [alpha, beta] = ROTATIONS[step % 2]!;
    const s = state.map((word, k) => word ^ older[k]!);
    for (let k = 0; k < 8; k++) {
      const x = rotl((s[k]! + s[k + 8]!) | 0, alpha) ^ constant[k]!;
      const y = rotl((s[k + 8]! + x) | 0, beta);
      s[k] = (x + y) | 0;
      s[k + 8] = rotl(y, GAMMA[k]!);
      constant[k] = (constant[k]! + rotl(constant[k]!, 8)) | 0;
    }
    state = SIGMA.map((from) => s[from]!);
    const next = newer.map((word, k) => (word + older[TAU[k % 8]! + (k & 8)]!) | 0);
    older = newer;
    newer = next;
  }
  return state.map((word, k) => word ^ older[k]!);
}

export function lsh256(message: Uint8Array): Uint8Array {
  const padded = new Uint8Array((Math.floor(message.length / BLOCK) + 1) * BLOCK);
  padded.set(message);
  padded[message.length] = 0x80;
  let cv = IV;
  for (let at = 0; at < padded.length; at += BLOCK)
    cv = compress(cv, new DataView(padded.buffer, at, BLOCK));
  const digest = new DataView(new ArrayBuffer(32));
  for (let k = 0; k < 8; k++) digest.setInt32(4 * k, cv[k]! ^ cv[k + 8]!, true);
  return new Uint8Array(digest.buffer);
}

export function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}
