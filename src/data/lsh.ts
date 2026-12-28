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

/** A cpu that was held at a clock says so. */
export const CPUS: { name: string; ghz?: number }[] = [
  { name: "apple m6" },
  { name: "intel i9", ghz: 3 },
  { name: "amd epyc", ghz: 3 },
];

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

/** What was measured: the hash, the core and the messages, of which some take several at once. */
export function measured(cpu: number): Localized {
  const { ghz } = CPUS[cpu]!;
  return both(
    `lsh-256, one core${ghz ? ` at ${ghz} ghz` : ""}, messages of 1 mib`,
    `lsh-256, um núcleo${ghz ? ` a ${ghz} ghz` : ""}, mensagens de 1 mib`,
  );
}
