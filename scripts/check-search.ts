/**
 * Asks the search what readers ask, against the index of a finished build (run after `bun run
 * build`), and measures it. A query passes when one of the posts it names comes first, or, with
 * `#id`, when the result also leads to that heading.
 *
 *   bun scripts/check-search.ts [--dist <dir>] [--show]
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { Finder } from "../src/scripts/search/find";
import type { Language } from "../src/lib/config";
import type { IndexedPost } from "../src/scripts/search/format";

const args = process.argv.slice(2);
const at = args.indexOf("--dist");
const dist = at < 0 ? "dist" : args[at + 1]!;
const show = args.includes("--show");

/** What is typed, and the posts that may come first. */
const ASKED: Record<Language, [query: string, ...first: string[]][]> = {
  en: [
    ["tcp", "tcp-impl"],
    ["udp", "udp-impl"],
    ["upstr", "upstreamer", "upstreamer-intro"],
    ["reverse proxy", "upstreamer", "upstreamer-intro"],
    ["proxy reverse", "upstreamer", "upstreamer-intro"],
    ["revers proxi", "upstreamer", "upstreamer-intro"],
    ["kernl", "based-kernel"],
    ["bootloader", "based-kernel"],
    ["bare metal rust", "based-kernel"],
    ["docker", "nix-intro"],
    ["npm install", "nix-intro"],
    ["dependency hell", "nix-intro"],
    ["pytorch", "rnn-rust"],
    ["neural network", "rnn-rust"],
    ["machine learning", "rnn-rust"],
    ["billion rows", "1brc"],
    ["simd", "1brc"],
    ["borrow checker", "gungnir"],
    ["best language for agents", "gungnir"],
    ["sqlite", "rinha-de-backend"],
    ["hamming", "hamming-rust"],
    ["error correction", "hamming-rust"],
    ["apple home", "iris"],
    ["led strip", "iris"],
    ["terraria", "terraria-autofish"],
    ["fishing", "terraria-autofish"],
    ["rsync", "modernizing-rsync"],
    ["raw sockets", "udp-impl", "tcp-impl"],
    ["tun device", "tcp-impl"],
    ["companion ip", "tcp-impl#the-companion-ip-problem"],
    ["nodelay", "upstreamer"],
    ["http parser", "http-impl"],
    ["blutooth", "iris"],
    ["volund", "autonomous-loops"],
  ],
  pt: [
    ["tcp", "tcp-impl"],
    ["núcleo", "based-kernel", "iris", "gungnir", "1brc", "upstreamer-intro"],
    ["bilhao de linhas", "1brc"],
    ["dependencias", "nix-intro"],
    ["dependência", "nix-intro"],
    ["faculdade udp", "udp-impl"],
    ["pesca", "terraria-autofish"],
    ["memoria terraria", "terraria-autofish"],
    ["fita de led", "iris"],
    ["codigos de hamming", "hamming-rust"],
    ["erros", "hamming-rust"],
    ["linguagens agentes", "gungnir"],
    ["reverse proxy", "upstreamer", "upstreamer-intro"],
    ["rede neural", "rnn-rust"],
    ["sistema operacional", "based-kernel"],
    ["pytorch", "rnn-rust"],
    ["sqlite", "rinha-de-backend"],
    ["babá", "autonomous-loops"],
    ["http do zero", "http-impl"],
    ["nix", "nix-intro"],
  ],
};

let failed = 0;
for (const lang of ["en", "pt"] as const) {
  const text = readFileSync(join(dist, "site", "e0", "main", lang, "search.json"), "utf8");
  const start = performance.now();
  const finder = await Finder.read(JSON.parse(text) as IndexedPost[]);
  const built = performance.now() - start;
  const times: number[] = [];
  for (const [query, ...first] of ASKED[lang]) {
    // Every beginning of it is asked too, as it is when it is typed.
    for (let end = 1; end <= query.length; end++) {
      const from = performance.now();
      finder.find(query.slice(0, end), 8);
      times.push(performance.now() - from);
    }
    const { results, loose } = finder.find(query, 8);
    const [best] = results;
    const right =
      best && first.some((want) => want === best.slug || want === `${best.slug}#${best.id}`);
    if (!right) failed++;
    if (!right || show) {
      const got = results.map(({ slug, id }) => (id ? `${slug}#${id}` : slug)).join(", ");
      console.log(
        `${right ? "ok  " : "FAIL"} ${lang} "${query}"${loose ? " (loose)" : ""}: ${got}`,
      );
    }
  }
  times.sort((a, b) => a - b);
  console.log(
    `${lang}: ${ASKED[lang].length} queries; ${(text.length / 1024).toFixed(0)} KB read in ${built.toFixed(1)} ms; ` +
      `a key takes ${times[times.length >> 1]!.toFixed(2)} ms, ${times.at(-1)!.toFixed(2)} ms at most`,
  );
}
if (failed) {
  console.error(`${failed} queries lead to the wrong post`);
  process.exit(1);
}
