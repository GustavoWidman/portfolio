import type { Localized } from "./types";

/** Sentences of the model fleet. `{rack}`, `{v}` and `{left}` are filled in by the script. */
export interface CoeusWords {
  rest: string;
  order: string;
  busy: string;
  away: string;
  healthy: string;
  all: string;
  one: string;
  most: string;
  cut: string;
  lost: string;
  back: string;
  stop: string;
  saved: string;
  catching: string;
  online: string;
  caught: string;
  racks: string[];
}

const COUNT = 7;
const named = (canary: string): string[] => [
  canary,
  ...Array.from({ length: COUNT - 1 }, (_, i) => `rack ${i + 2}`),
];

export const COEUS: Localized<{
  about: string;
  deploy: string;
  network: string;
  live: CoeusWords;
}> = {
  en: {
    about:
      "a model of a fleet. the canary already runs v42, other machines are taking it. one is off the network and still runs v41.",
    deploy: "deploy",
    network: "network",
    live: {
      rest: "the whole fleet runs v{v}.",
      order: "v{v} is out. the canary goes first.",
      busy: "v{v} is still on its way.",
      away: "the canary is away, so the rest wait for it.",
      healthy: "the canary is healthy. going on.",
      all: "v{v} is everywhere.",
      one: "v{v} is out. one machine will catch up later.",
      most: "v{v} is out. {left} machines will catch up later.",
      cut: "{rack} is off the network. it stays on v{v}.",
      lost: "{rack} lost its network halfway.",
      back: "{rack} lost its network and went back to v{v}.",
      stop: "the canary went back to v{v}, so nobody else moves.",
      saved: "{rack} is back in time and carries on.",
      catching: "{rack} is back and catching up with v{v}.",
      online: "{rack} is back on the network.",
      caught: "{rack} caught up. it runs v{v}.",
      racks: named("the canary"),
    },
  },
  pt: {
    about:
      "um modelo de uma frota. a canária já roda a v42 e outras máquinas estão recebendo. uma está fora da rede e ainda roda a v41.",
    deploy: "fazer deploy",
    network: "rede",
    live: {
      rest: "a frota inteira roda a v{v}.",
      order: "saiu a v{v}. a canária vai primeiro.",
      busy: "a v{v} ainda está a caminho.",
      away: "a canária está fora, então o resto espera por ela.",
      healthy: "a canária está saudável. seguindo.",
      all: "a v{v} está em todas.",
      one: "saiu a v{v}. uma máquina recebe depois.",
      most: "saiu a v{v}. {left} máquinas recebem depois.",
      cut: "{rack} saiu da rede. continua na v{v}.",
      lost: "{rack} perdeu a rede no meio do caminho.",
      back: "{rack} perdeu a rede e voltou pra v{v}.",
      stop: "a canária voltou pra v{v}, então ninguém mais se mexe.",
      saved: "{rack} voltou a tempo e segue.",
      catching: "{rack} voltou e está recebendo a v{v}.",
      online: "{rack} voltou pra rede.",
      caught: "{rack} está em dia, na v{v}.",
      racks: named("a canária"),
    },
  },
};
