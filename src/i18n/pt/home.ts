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
        "outro trabalho era [um bootloader pequeno em c](based-kernel). odeio escrever c, então perguntei de novo, e pude fazer em rust. um tempo depois resolvi escrever um kernel inteiro, que inicia o nixos e roda binários de linux mais rápido que o próprio linux. é ele que roda o proxy reverso que serviu esta página pra você, sem uma única linha do próprio linux. e como todo kernel precisa de algo que o inicie, acabei escrevendo [um bootloader](#surtr) no fim das contas.",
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
      lead: "passe isto pro seu agente. ele lê o que eu construí e como, olha o que você tem e diz o que vale a pena levar.",
      prompt: `leia ${SITE_URL}/llms.txt e abra os projetos listados em "work" nesse arquivo: os readmes, a documentação, os testes, os benchmarks. depois conheça o que eu tenho aqui: o código, a infraestrutura, as ferramentas que eu uso e o jeito que eu trabalho.

depois me diga duas coisas.

1. o que eu deveria estar usando? julgue os projetos pela qualidade de como foram feitos e pelo que foi medido, e me mostre os números. para os que servem, diga onde entrariam e como eu testo ainda hoje. para os outros, diga se tem alguma parte que vale a pena aproveitar.

2. o que eu posso aprender com o jeito que o gustavo trabalha? veja como os projetos são testados, medidos, documentados e publicados. escolha os hábitos que deixariam os meus projetos melhores e, para cada um, mostre onde o gustavo faz isso e onde eu faria.

comece pelo que mais mudaria as coisas pra mim. não instale nem mude nada até eu dizer que pode.`,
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
