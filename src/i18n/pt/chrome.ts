import type { chrome as en } from "../en/chrome";
import type { Widen } from "../types";

export const chrome: Widen<typeof en> = {
  locale: "pt-BR",
  languageName: "português",
  site: {
    title: "gustavo widman",
    description:
      "engenheiro de software @ azion. meus servidores rodam com um proxy, um sistema de deploy e um monitoramento que eu fiz, e um deles inicia no meu próprio kernel.",
    skipToContent: "pular para o conteúdo",
  },
  nav: {
    label: "principal",
    brand: "gustavo widman, início",
    home: "início",
    about: "sobre",
    work: "projetos",
    research: "pesquisa",
    writing: "textos",
    contact: "contato",
    language: "idioma",
    theme: "modo escuro",
  },
  footer: {
    source: "código",
    feed: "rss",
    llms: "llms.txt",
  },
};
