/**
 * How much one core hashes in a second with LSH-256, in messages of 1 MiB: shimeji and nine
 * other implementations, each with its fastest code there.
 *
 * Gigabytes per second, medians, from `paper/data/numbers.json` of
 * https://github.com/GustavoWidman/shimeji: `cells` for the apple m6 and the intel i9 (bytes
 * per nanosecond) and `servers.zen4` for the amd epyc (its clock by cycles per byte).
 */
import { both } from "./types";
import type { Localized } from "./types";

export const CPUS = ["apple m6", "intel i9", "amd epyc"];

/** Several messages at once, side by side in the vector registers of the core. */
type Lanes = 2 | 4 | 8;

export interface Stream {
  name: string;
  /** Its flow by cpu, and how many messages at once it takes for that; 0 does not run there. */
  flow: [flow: number, lanes?: Lanes][];
  own?: "one" | "many";
}

// prettier-ignore
export const STREAMS: Stream[] = [
  { name: "shimeji", own: "many", flow: [[3.051, 4], [2.192, 8], [1.997, 8]] },
  { name: "shimeji", own: "one", flow: [[1.873], [1.035], [1.07]] },
  { name: "mcrypto", flow: [[1.576, 2], [1.165, 2], [1.452, 2]] },
  { name: "kisa", flow: [[1.486], [0.967], [1.061]] },
  { name: "digestpp", flow: [[1.196], [0.477], [0.39]] },
  { name: "allcrypt", flow: [[1.136], [0.295], [0.27]] },
  { name: "go-krypto", flow: [[0.814], [0.949], [1.058]] },
  { name: "lsh256", flow: [[0.575], [0.364], [0.332]] },
  { name: "crypto++", flow: [[0.374], [0.416], [0.295]] },
  { name: "kim et al.", flow: [[0], [0.988], [1.048]] },
  { name: "choi & seo", flow: [[0], [0.562], [0.549]] },
];

const LANES: Record<Lanes, Localized> = {
  2: both("2 at once", "2 por vez"),
  4: both("4 at once", "4 por vez"),
  8: both("8 at once", "8 por vez"),
};

/** What a stream does besides its name; only shimeji's own two are told apart when they do not. */
export function manner({ own, flow }: Stream, cpu: number): Localized | undefined {
  const lanes = flow[cpu]![1];
  if (lanes) return LANES[lanes];
  return own ? both("1 at a time", "1 por vez") : undefined;
}

/** The streams that run, from the widest to the narrowest, as places in `STREAMS`. */
export function ranked(cpu: number): number[] {
  const flow = (i: number): number => STREAMS[i]!.flow[cpu]![0];
  return STREAMS.map((_, i) => i)
    .filter((i) => flow(i) > 0)
    .toSorted((a, b) => flow(b) - flow(a));
}

export const LSH_WORDS = {
  caption: both(
    "an arm of the river is as wide as what one core hashes in a second with lsh-256, in messages of 1 mib. “4 at once” is four messages side by side in the core's vector registers. the i9 and the epyc run at 3 ghz.",
    "cada braço do rio tem a largura do que um núcleo processa por segundo com lsh-256, em mensagens de 1 mib. “4 por vez” são quatro mensagens lado a lado nos registradores vetoriais do núcleo. o i9 e o epyc rodam a 3 ghz.",
  ),
  cpu: both("cpu", "cpu"),
};
