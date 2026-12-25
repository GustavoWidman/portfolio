import type { home as en } from "../en/home";
import type { Widen } from "../types";

export const home: Widen<typeof en> = {
  home: {
    scope: {
      at: "Em",
      delta: "Δ vs melhor outro",
      deltaRow: "Δ vs melhor outro proxy",
      nextBest: "segundo melhor",
      otherProxies: "outros proxies",
      target: "Alvo",
      slowest: "requisição mais lenta",
      tableCaption: "Latência por percentil, mais a requisição mais lenta",
      group:
        "Latência por percentil. As setas esquerda e direita movem a leitura. A tabela abaixo lista todos os valores.",
    },
    columns: {
      attempt: "tentativa",
    },
    hero: {
      lead: "meus servidores rodam com um proxy, um sistema de deploy e um monitoramento que eu fiz. um deles inicia no meu próprio kernel.",
      role: "engenheiro de software @ azion, uma plataforma de edge computing. são paulo.",
    },
    about: {
      title: "sobre",
      lead: "eu odeio mágica.",
      body: [
        "a faculdade pediu um [udp do zero](udp-impl). perguntei se podia ser em rust, e saiu do controle: depois veio o [tcp](tcp-impl), depois o [http](http-impl), depois [um proxy reverso](upstreamer), e foi ele que serviu esta página pra você.",
        "outro trabalho era [um bootloader pequeno em c](based-kernel). odeio escrever c, então perguntei de novo. um tempo depois escrevi um kernel que inicia o nixos.",
        "escrevo software profissionalmente desde 2021. escrevo sobre o que construo, sempre em minúsculas, e guardo os números que me fazem passar vergonha. quase tudo tem nome de mito: coeus gira o céu, phoebe é a esposa dele, e as nornas entalham o destino nas raízes de uma árvore.",
      ],
    },
    career: {
      title: "como cheguei aqui",
    },
    work: {
      title: "projetos",
      index: "projetos",
      writeup: "texto",
    },
    research: {
      title: "pesquisa",
      paper: "artigo",
      code: "código",
      post: "texto",
    },
    writing: {
      title: "textos",
      all: (count: number): string => `todos os ${count} textos`,
    },
    contact: {
      title: "escreva pra mim",
      copy: "copiar",
      copied: "copiado",
      resume: "currículo",
    },
    still: "parar a água",
    flow: "deixar correr",
  },
};
