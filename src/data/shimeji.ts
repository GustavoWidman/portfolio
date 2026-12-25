import { both } from "./types";
import type { Localized } from "./types";

/** The word the mushrooms grow from until a visitor changes it, and how long it may be. */
export const WORD = "shimeji";
export const WORD_MAX = 10;

export interface Speed {
  name: string;
  /** What it is written in. */
  by: string;
  /** CPU cycles per byte: LSH-256-256, one message of 1 MiB at a time, on an Apple M6. */
  cycles: number;
  /** Left out where there is little room. */
  extra?: boolean;
}

/**
 * The fastest implementation in each language, medians of three runs, from
 * `paper/data/numbers.json` (`cells.m6.lsh256.1048576.<name>.cyc`) of
 * https://github.com/GustavoWidman/shimeji. In Rust that is the fastest after shimeji.
 */
export const SPEEDS: Speed[] = [
  { name: "shimeji", by: "rust", cycles: 2.4273 },
  { name: "kisa", by: "c", cycles: 3.01165 },
  { name: "digestpp", by: "c++", cycles: 3.83215 },
  { name: "allcrypt", by: "rust", cycles: 4.0303, extra: true },
  { name: "mcrypto", by: "mojo", cycles: 5.16255, extra: true },
  { name: "go-krypto", by: "go", cycles: 5.6707 },
];

export const SHIMEJI_TEXT = {
  figure: both(
    "a cluster of beech mushrooms; the marks on their caps are drawn from the hash of a word",
    "um cacho de cogumelos shimeji; as marcas dos chapéus são desenhadas a partir do hash de uma palavra",
  ),
  word: both("word to hash", "palavra para o hash"),
  change: both("change one letter", "mudar uma letra"),
  digest: both("first characters of the digest", "primeiros caracteres do hash"),
  /** Unit, message and cpu of the chart, and where the comparison is less kind. */
  caption: both(
    "cpu cycles per byte of lsh-256 on an apple m6, against the fastest in each language. shorter is faster. on three other cpus the lead is smaller, and on the ampereone mcrypto wins.",
    "ciclos de cpu por byte de lsh-256 num apple m6, contra a mais rápida de cada linguagem. menor é mais rápido. em outras três cpus a vantagem é menor, e na ampereone a mcrypto ganha.",
  ) as Localized,
  short: both(
    "cpu cycles per byte of lsh-256, apple m6. shorter is faster.",
    "ciclos de cpu por byte, lsh-256, apple m6. menor é melhor.",
  ) as Localized,
};
