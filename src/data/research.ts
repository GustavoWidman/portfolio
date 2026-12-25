import { both } from "./types";
import type { Localized, Text } from "./types";

export interface Paper {
  id: string;
  title: Text;
  /** Rich text (`components/home/Rich.astro`). */
  body: Localized;
  /** Co-author, venue and date. */
  note: Localized;
  doi?: string;
  /** The paper itself, where it has no DOI. */
  pdf?: string;
  code?: string;
  crate?: string;
  /** Blog post about the work, linked when released. */
  post?: string;
}

export const PAPERS: Paper[] = [
  {
    id: "gungnir",
    title: "does the language matter to a coding agent?",
    body: both(
      "nine models wrote 5,888 programs in eight languages. *rust came first for every model*.",
      "nove modelos escreveram 5.888 programas em oito linguagens. *rust ficou em primeiro para todos os modelos*.",
    ),
    note: both(
      "with laíza ribeiro da silva. ssrn, november 2026",
      "com laíza ribeiro da silva. ssrn, novembro de 2026",
    ),
    doi: "10.2139/ssrn.7695922",
    code: "https://github.com/GustavoWidman/gungnir",
    post: "gungnir",
  },
  {
    id: "volund",
    title: "volund: an empirical study of unattended multi-agent program optimization",
    body: both(
      "agents left alone made one program *2.24, 4.55 and 5.45 times faster* in three runs.",
      "sem ninguém por perto, agentes deixaram um programa *2,24, 4,55 e 5,45 vezes mais rápido* em três rodadas.",
    ),
    note: both(
      "with laíza ribeiro da silva. ssrn, october 2026",
      "com laíza ribeiro da silva. ssrn, outubro de 2026",
    ),
    doi: "10.2139/ssrn.7610439",
    code: "https://github.com/GustavoWidman/volund",
    post: "autonomous-loops",
  },
  {
    id: "shimeji",
    title: "fast lsh-256 and lsh-512 in pure rust on arm and x86",
    body: both(
      "korea's hash standard in pure rust. on one core of an apple m6 it hashes *3 gigabytes a second*, almost twice as much as the best of nine other implementations. post-quantum signatures built on it are made *up to 2.2 times as fast*.",
      "o padrão de hash da coreia em rust puro. num só núcleo de um apple m6 ele processa *3 gigabytes por segundo*, quase o dobro da melhor de nove outras implementações. assinaturas pós-quânticas feitas com ele ficam prontas *até 2,2 vezes mais rápido*.",
    ),
    note: both("with joão victor wandermurem, 2026", "com joão victor wandermurem, 2026"),
    pdf: "https://github.com/GustavoWidman/shimeji/blob/main/fast_lsh_256_and_lsh_512_in_pure_rust_on_arm_and_x86.pdf",
    code: "https://github.com/GustavoWidman/shimeji",
    crate: "https://crates.io/crates/shimeji",
  },
  {
    id: "ferrisync",
    title: "ferrisync",
    body: both(
      "rsync-style file synchronization in rust. research in progress, no public code yet.",
      "sincronização de arquivos no estilo do rsync, em rust. pesquisa em andamento, ainda sem código público.",
    ),
    note: both("in progress", "em andamento"),
    post: "modernizing-rsync",
  },
];
