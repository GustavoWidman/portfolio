import { both } from "./types";
import type { Localized, Text } from "./types";

export interface Paper {
  id: string;
  title: Text;
  body: Localized;
  /** Co-author, venue and date. */
  note: Localized;
  doi?: string;
  code?: string;
  /** Blog post about the work, linked when released. */
  post?: string;
}

export const PAPERS: Paper[] = [
  {
    id: "gungnir",
    title: "does the language matter to a coding agent?",
    body: both(
      "nine models wrote 5,888 programs in eight languages. rust came first for every model.",
      "nove modelos escreveram 5.888 programas em oito linguagens. rust ficou em primeiro para todos os modelos.",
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
      "agents left alone made one program 2.24, 4.55 and 5.45 times faster in three runs.",
      "sem ninguém por perto, agentes deixaram um programa 2,24, 4,55 e 5,45 vezes mais rápido em três rodadas.",
    ),
    note: both(
      "with laiza ribeiro silva. ssrn, october 2026",
      "com laiza ribeiro silva. ssrn, outubro de 2026",
    ),
    doi: "10.2139/ssrn.7610439",
    code: "https://github.com/GustavoWidman/volund",
    post: "autonomous-loops",
  },
  {
    id: "lsh",
    title: "fast lsh-256 and lsh-512 in pure rust on arm and x86",
    body: both("the paper behind shimeji.", "o artigo por trás do shimeji."),
    note: both("with joão victor wandermurem, 2026", "com joão victor wandermurem, 2026"),
    code: "https://github.com/GustavoWidman/shimeji",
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
