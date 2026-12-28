import { both } from "./types";
import type { Localized } from "./types";

export interface System {
  name: string;
  /** The kernel it runs on, where that is worth saying. */
  kernel?: string;
  /** What there is to say once it runs. */
  up: Localized;
}

/** The menu of a desktop, in the order surtr shows it. The first one starts by itself. */
export const SYSTEMS: System[] = [
  { name: "nixos", up: both("nixos is up.", "o nixos subiu.") },
  {
    name: "nixos",
    kernel: "epitaph",
    up: both("epitaph is up, and nixos on it.", "o epitaph subiu, com o nixos em cima."),
  },
  {
    name: "windows 11",
    up: both("windows is getting updates ready.", "o windows está preparando atualizações."),
  },
];

/** Seconds the menu waits. */
export const WAIT = 5;

export interface Loader {
  name: string;
  /** Milliseconds it adds to a boot. */
  value: number;
  /** Left out where there is little room. */
  extra?: boolean;
}

/** Medians of 30 rounds, from the table in the readme of https://github.com/GustavoWidman/surtr. */
export const LOADERS: Loader[] = [
  { name: "surtr", value: 5.8 },
  { name: "systemd-boot", value: 13 },
  { name: "refind", value: 27.2, extra: true },
  { name: "grub", value: 87.7 },
  { name: "limine", value: 232.7 },
];

export const SURTR = {
  figure: both(
    "a sword stuck in the ground, with fire that climbs its blade while the menu waits",
    "uma espada fincada no chão, com fogo que sobe pela lâmina enquanto o menu espera",
  ),
  menu: both("systems to start", "sistemas para iniciar"),
  wait: both("starts in", "inicia em"),
  again: both("restart", "reiniciar"),
  caption: both(
    "milliseconds a bootloader adds to a boot. shorter is faster.",
    "milissegundos que um bootloader soma à inicialização. menor é mais rápido.",
  ),
  short: both("ms added to a boot", "ms a mais por boot"),
};
