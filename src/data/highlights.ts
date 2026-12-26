import { both } from "./types";
import type { Language } from "../lib/config";
import type { Localized } from "./types";

/**
 * The words that carry a post's excerpt, lit in the lists that show it. Each is a phrase of
 * that excerpt, letter for letter; one that is not in it fails the build.
 */
const HIGHLIGHTS: Readonly<Record<string, Localized>> = {
  "1brc": both("a performance rabbit hole", "um buraco de performance"),
  "autonomous-loops": both(
    "no longer needs me at the keyboard",
    "não depende mais de eu estar no teclado",
  ),
  "based-kernel": both("writing raw assembly", "escrever assembly"),
  gungnir: both("rust came first for every one of them", "rust ficou em primeiro para todos eles"),
  "hamming-rust": both("correct their own errors", "corrigem seus próprios erros"),
  iris: both("a very opinionated color correction", "uma correção de cor com opiniões fortes"),
  "nix-intro": both("never have to run npm install again", "nunca mais ter que rodar npm install"),
  "rinha-de-backend": both("~2900 rps", "~2900 rps"),
  "rnn-rust": both("60x faster than pytorch", "60x mais rápida que o pytorch"),
  "tcp-impl": both(
    "without touching the socket api once",
    "sem tocar na api de sockets nem uma vez",
  ),
  "udp-impl": both("it spiraled from there", "escalou a partir daí"),
  "upstreamer-intro": both("664,121 requests per second", "664.121 requisições por segundo"),
};

/** An excerpt around its lit words: what comes before them, the words, and what comes after. */
export function lightUp(slug: string, lang: Language, excerpt: string): [string, string, string] {
  const words = HIGHLIGHTS[slug]?.[lang];
  if (!words) return [excerpt, "", ""];
  const at = excerpt.indexOf(words);
  if (at < 0) throw new Error(`"${words}" is not in the ${lang} excerpt of ${slug}`);
  return [excerpt.slice(0, at), words, excerpt.slice(at + words.length)];
}
