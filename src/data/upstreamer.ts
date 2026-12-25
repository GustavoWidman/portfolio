/**
 * Requests per second of upstreamer and ten other servers, from the project's benchmark
 * document (docs/benchmarks.md, measured 2026-12-16). Shared by the markup and the script
 * that draws the lanes.
 */
import { both } from "./types";
import type { Localized, Text } from "./types";
import type { Language } from "../lib/config";

export const BENCHMARKS_URL =
  "https://github.com/GustavoWidman/upstreamer/blob/main/docs/benchmarks.md";
export const SUBJECT = "upstreamer";

export interface Benchmark {
  id: string;
  tab: Text;
  /** What one request was. */
  note: Localized;
  /** What the numbers count, where it is not plain requests per second. */
  unit?: Localized;
  /** The load generator ran out before the subject did, so its number is a lower bound. */
  atLeast?: true;
  /** Fastest first. */
  results: readonly (readonly [server: string, perSecond: number])[];
  /** Servers that cannot take this test, and why. */
  absent?: { servers: readonly string[]; why: Localized };
}

const noHttp2 = { servers: ["sozu"], why: both("no http/2", "sem http/2") };

export const BENCHMARKS: readonly Benchmark[] = [
  {
    id: "http2",
    tab: "http/2",
    note: both("1 kib answers over http/2", "respostas de 1 kib, http/2"),
    results: [
      [SUBJECT, 664_121],
      ["h2o", 388_624],
      ["nginx", 319_640],
      ["haproxy", 234_828],
      ["lighttpd", 141_168],
      ["envoy", 111_431],
      ["ferron", 78_614],
      ["httpd", 77_174],
      ["traefik", 53_499],
      ["caddy", 48_564],
    ],
    absent: noHttp2,
  },
  {
    id: "pages",
    tab: both("page loads", "páginas"),
    note: both("simulated browsers", "navegadores simulados"),
    unit: both("requests per second, sustained", "requisições/s sustentadas"),
    results: [
      [SUBJECT, 64_000],
      ["h2o", 48_000],
      ["ferron", 32_000],
      ["haproxy", 32_000],
      ["nginx", 32_000],
      ["lighttpd", 24_000],
      ["envoy", 16_000],
      ["httpd", 16_000],
      ["caddy", 12_000],
      ["traefik", 12_000],
    ],
    absent: noHttp2,
  },
  {
    id: "tls",
    tab: both("new visitors", "novas visitas"),
    note: both("a tls handshake each", "um handshake tls cada"),
    results: [
      [SUBJECT, 30_919],
      ["h2o", 21_857],
      ["sozu", 19_641],
      ["envoy", 17_101],
      ["ferron", 14_815],
      ["lighttpd", 13_127],
      ["nginx", 12_286],
      ["traefik", 10_078],
      ["caddy", 9_909],
      ["haproxy", 9_886],
      ["httpd", 9_350],
    ],
  },
  {
    id: "files",
    tab: both("static files", "arquivos"),
    note: both("1 kib files over http/2", "arquivos de 1 kib, http/2"),
    unit: both("requests per second or more", "requisições/s ou mais"),
    atLeast: true,
    results: [
      [SUBJECT, 1_793_277],
      ["h2o", 1_577_410],
      ["lighttpd", 1_353_781],
      ["nginx", 423_030],
      ["httpd", 94_371],
      ["ferron", 87_230],
      ["caddy", 62_816],
    ],
    absent: {
      servers: ["envoy", "haproxy", "sozu", "traefik"],
      why: both("doesn't serve files", "não serve arquivos"),
    },
  },
];

export const SERVERS: readonly string[] = [
  SUBJECT,
  "h2o",
  "nginx",
  "haproxy",
  "envoy",
  "caddy",
  "traefik",
  "lighttpd",
  "ferron",
  "httpd",
  "sozu",
];

export const COPY = {
  en: {
    locale: "en-US",
    tabs: "benchmark",
    unit: "requests per second",
    times: (server: string): string => `as fast as ${server}`,
    orMore: "or more",
    machine: "two cores of an i9-13900k",
    source: "all the numbers",
    some: (shown: number, all: number): string => `${shown} of ${all}`,
    all: "show all",
    fewer: "show fewer",
  },
  pt: {
    locale: "pt-BR",
    tabs: "benchmark",
    unit: "requisições por segundo",
    times: (server: string): string => `a velocidade do ${server}`,
    orMore: "ou mais",
    machine: "dois núcleos de um i9-13900k",
    source: "todos os números",
    some: (shown: number, all: number): string => `${shown} de ${all}`,
    all: "ver todos",
    fewer: "ver menos",
  },
} as const satisfies Record<Language, unknown>;

/**
 * The lanes to show when only `count` fit: the subject, the runner-up, then the servers a
 * reader is most likely to know (the order of `SERVERS`), then the fastest of the rest.
 */
export function pickLanes({ results }: Benchmark, count: number): Set<string> {
  const ranked = results.map(([server]) => server);
  const known = SERVERS.slice(2, 7).filter((server) => ranked.includes(server));
  return new Set([...new Set([...ranked.slice(0, 2), ...known, ...ranked])].slice(0, count));
}
