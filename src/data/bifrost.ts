import { both } from "./types";

/** The port of the picture, and the zone its bridges live under (the one in bifrost's readme). */
export const PORT = 3000;
export const ZONE = "preview.example.com";
/** The longest a bridge stands. The picture goes through an hour of it every second. */
export const HOURS = 48;

/** The first bridge. The next ones get a name from the lists, made like bifrost makes them. */
export const FIRST = "quiet-otter-x7k2";
const ADJECTIVES = ["brave", "calm", "gentle", "lucky", "mellow", "quiet", "swift", "tidy"];
const NOUNS = ["badger", "falcon", "heron", "lynx", "otter", "raven", "salmon", "walrus"];
const LETTERS = "23456789abcdefghjkmnpqrstuvwxyz";

export function nameBridge(chance: () => number = Math.random): string {
  const of = (list: ArrayLike<string>): string => list[Math.floor(chance() * list.length)]!;
  const tail = Array.from({ length: 4 }, () => of(LETTERS)).join("");
  return `${of(ADJECTIVES)}-${of(NOUNS)}-${tail}`;
}

export const COMMANDS = {
  open: `bifrost open ${PORT}`,
  close: (name: string): string => `bifrost close ${name}`,
};

export const BIFROST = {
  figure: both(
    "a mark burnt into the ground, and a beam of six colors that lands on it while a bridge is open",
    "uma marca queimada no chão, e um feixe de seis cores que cai nela enquanto uma ponte está aberta",
  ),
  left: both("{h}h left", "faltam {h}h"),
  open: both("anyone with the link can see port 3000.", "quem tiver o link vê a porta 3000."),
  shut: both(`port ${PORT} is all yours.`, `a porta ${PORT} é só sua.`),
  closed: both("closed. the link leads nowhere.", "fechada. o link não leva a lugar nenhum."),
  over: both("two days are up. it closed itself.", "dois dias se passaram. ela se fechou sozinha."),
};
