import { SITE_URL } from "../../lib/config";
import type { home as en } from "../en/home";
import type { Widen } from "../types";

export const home: Widen<typeof en> = {
  home: {
    hero: {
      lead: "engenheiro de sistemas obcecado por reinventar a\u00a0roda. afinal,\u00a0por\u00a0que\u00a0não?",
      role: "engenheiro de software @ azion, uma plataforma de edge computing.",
    },
    about: {
      title: "sobre",
      lead: "eu odeio mágica, e amo rust.",
      body: [
        "a faculdade pediu um [udp do zero](udp-impl). perguntei se podia usar rust, e saiu do controle: depois veio o [tcp](tcp-impl), depois o [http](http-impl), depois [um proxy reverso completo](upstreamer), que hoje é quem serviu esta página pra você.",
        "outro trabalho era [um bootloader pequeno em c](based-kernel). odeio escrever c, então perguntei de novo, e pude fazer em rust. um tempo depois resolvi escrever um kernel inteiro, que inicia o nixos e roda binários de linux mais rápido que o próprio linux. é ele que roda o proxy reverso que serviu esta página pra você, sem uma única linha do próprio linux.",
        "escrevo software profissionalmente desde 2021, e por paixão há um pouco mais de tempo. às vezes gosto de escrever sobre o que construo. tento manter os números que me deixam mal na foto, me perdoe se eu não mantiver.",
      ],
    },
    career: {
      title: "como cheguei aqui",
    },
    work: {
      title: "projetos",
      index: "projetos",
      writeup: "texto",
      next: "próximo",
    },
    adopt: {
      title: "algo aqui serve pra você?",
      lead: "passe isto pro seu agente. ele lê o que eu construí, olha o que você tem e diz o que vale a pena adotar.",
      prompt: `leia ${SITE_URL}/llms.txt e o readme de cada projeto listado em "work" nesse arquivo. depois olhe o que eu tenho aqui: o código, a infraestrutura, as ferramentas que eu uso. se você não conseguir ver nada disso, me pergunte.

quais desses projetos eu poderia adotar, e o que cada um substituiria? para cada um, me diga o que eu ganharia, o que a troca me custaria e o que pode dar errado. confira a licença e a maturidade dele. seja exigente: se nada servir, diga.

não instale nem mude nada ainda.`,
      copy: "copiar o prompt",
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
    },
    still: "parar a água",
    flow: "deixar correr",
  },
};
