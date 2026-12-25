import type { chrome as en } from "../en/chrome";
import type { Widen } from "../types";

export const chrome: Widen<typeof en> = {
  locale: "pt-BR",
  languageName: "português",
  site: {
    title: "gustavo widman",
    description:
      "engenheiro de sistemas obcecado por reinventar a roda. engenheiro de software @ azion, uma plataforma de edge computing.",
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
    blog: "blog",
    contact: "contato",
    language: "idioma",
    theme: "modo escuro",
  },
  footer: {
    source: "código",
  },
  contacts: {
    label: "contato",
    email: "email",
    copied: "copiado",
    resume: "currículo",
    resumeIn: { en: "em inglês", pt: "em português" },
  },
};
