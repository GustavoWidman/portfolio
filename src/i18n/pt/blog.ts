import { search } from "./search";
import type { blog as en } from "../en/blog";
import type { Widen } from "../types";

export const blog: Widen<typeof en> = {
  ...search,
  blog: {
    title: "blog",
    heading: "textos",
    description:
      "artigos sobre sistemas em rust, redes a partir de raw sockets, infraestrutura de edge/cdn, nixos e trabalho de performance.",
    lede: "o que eu construo, como funciona e quanto mediu.",
    empty: "nenhum texto ainda.",
    newest: "mais recente",
    start: "comece por aqui",
    all: "tudo",
  },
  post: {
    readingTime: (minutes: number): string => `${minutes} min`,
    readIn: "em português",
    toc: "conteúdo",
    tocLabel: "sumário",
    sections: (count: number): string => (count === 1 ? "1 seção" : `${count} seções`),
    keyFigures: "números-chave",
    previous: "anterior",
    next: "próximo",
    moreWriting: "mais textos",
    backToBlog: "todos os textos",
    copyCode: "copiar",
    copiedCode: "copiado",
    wrapCode: "quebrar linhas",
    unwrapCode: "linhas inteiras",
    closeImage: "fechar",
    replay: {
      play: "reproduzir",
      pause: "pausar",
      again: "repetir",
      position: "comando {n} de {total}",
      seek: "comando da sessão",
      failed: "builds com falha",
      commands: "comandos",
      minutes: "minutos",
      passed: "testes ocultos aprovados",
      notes: "momentos da sessão",
    },
    markdown: "markdown",
  },
  scheduled: {
    badge: "em breve",
    units: { days: "d", hours: "h", minutes: "min", seconds: "s" },
    released: "publicado. recarregue a página para ler.",
  },
};
