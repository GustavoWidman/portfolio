import type { Localized } from "./types";

/** A message in two parts. `{dead}`, `{teller}`, `{up}` and `{all}` are filled in by the script. */
export type Note = [first: string, then: string];

export interface PhoebeWords {
  whole: Note;
  some: Note;
  one: Note;
  down: Note;
  alone: Note;
  last: Note;
  back: Note;
  single: Note;
  /** Numbers in words, from none up. */
  count: string[];
}

export const PHOEBE: Localized<{ about: string; node: string; live: PhoebeWords }> = {
  en: {
    about:
      "a model of the nodes. every one of them shows the same cpu chart, because each keeps a full copy. when one goes down, another one tells.",
    node: "node",
    live: {
      whole: ["the same cpu chart on every node.", "each one keeps a full copy."],
      some: ["{up} of {all} left.", "nothing is lost."],
      one: ["one of {all} left.", "the chart is still here."],
      down: ["node {dead} is down.", "told by node {teller}."],
      alone: ["node {dead} is down.", "told by node {teller}, the last one up."],
      last: ["that was the last copy.", "nobody is left to tell you."],
      back: ["node {dead} is back.", "it is catching up."],
      single: ["node {dead} is back.", "it is on its own for now."],
      count: ["none", "one", "two", "three", "four", "five", "six"],
    },
  },
  pt: {
    about:
      "um modelo dos nós. todos mostram o mesmo gráfico de cpu, porque cada um guarda uma cópia completa. quando um cai, outro avisa.",
    node: "nó",
    live: {
      whole: ["o mesmo gráfico de cpu em todos os nós.", "cada um guarda uma cópia completa."],
      some: ["sobraram {up} de {all}.", "nada se perdeu."],
      one: ["sobrou um de {all}.", "o gráfico continua aqui."],
      down: ["o nó {dead} caiu.", "quem avisou foi o nó {teller}."],
      alone: ["o nó {dead} caiu.", "quem avisou foi o nó {teller}, o último de pé."],
      last: ["essa era a última cópia.", "não sobrou ninguém pra avisar."],
      back: ["o nó {dead} voltou.", "está recuperando o que perdeu."],
      single: ["o nó {dead} voltou.", "por enquanto está sozinho."],
      count: ["nenhum", "um", "dois", "três", "quatro", "cinco", "seis"],
    },
  },
};

/** Fills the places of a sentence. */
export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]));
}
