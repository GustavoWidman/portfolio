/**
 * Epitaph next to linux, from the readme of the project: both kernels as guests of the same
 * machine, medians of five rounds. Shared by the markup and the script that draws the race.
 */
import { both } from "./types";
import type { Text } from "./types";
import type { Language } from "../lib/config";

export const README_URL = "https://github.com/GustavoWidman/epitaph-os#readme";

/** Milliseconds from the start of the kernel until nginx takes connections on nixos. */
export const BOOT = { linux: 483, epitaph: 156 } as const;

export interface Everyday {
  label: Text;
  linux: number;
  epitaph: number;
  unit: string;
}

export const EVERYDAY: readonly Everyday[] = [
  { label: "ssh localhost true", linux: 132, epitaph: 29, unit: "ms" },
  { label: "podman run", linux: 46, epitaph: 13, unit: "ms" },
  {
    label: both("memory of the idle machine", "memória da máquina parada"),
    linux: 352,
    epitaph: 200,
    unit: "mib",
  },
];

interface Copy {
  end: string;
  again: string;
  slow: string;
  note: string;
  /** The same in a line of a phone. */
  short: string;
  source: string;
  picture: string;
}

export const COPY: Record<Language, Copy> = {
  en: {
    end: "nginx is up",
    again: "boot again",
    slow: "ten times slower",
    note: "same vm, apple m6. linux still wins 211 of 667 measurements.",
    short: "same vm, apple m6. linux still wins some.",
    source: "more numbers",
    picture:
      "the same nixos machine starting on linux and on epitaph, until nginx takes connections",
  },
  pt: {
    end: "nginx no ar",
    again: "iniciar de novo",
    slow: "dez vezes mais devagar",
    note: "mesma vm, apple m6. o linux ainda ganha em 211 de 667 medições.",
    short: "mesma vm, apple m6. o linux ainda ganha umas.",
    source: "mais números",
    picture: "a mesma máquina nixos iniciando no linux e no epitaph, até o nginx aceitar conexões",
  },
};

/** What comes up on the way, in order. Both logs name the same things, fewer when one is short. */
const MILESTONES = ["cpus", "initramfs", "/dev", "pid 1", "ext4", "udev", "sshd", "nginx"] as const;

/** The ones to keep first in a log with few lines. */
const KEEP: readonly string[] = [
  "nginx",
  "cpus",
  "pid 1",
  "sshd",
  "ext4",
  "initramfs",
  "udev",
  "/dev",
];

export function milestones(lines: number): readonly string[] {
  return MILESTONES.filter((name) => KEEP.indexOf(name) < lines);
}

export function milliseconds(value: number): string {
  return `${Math.round(value)} ms`;
}

export type Side = keyof typeof BOOT;
export const SIDES: readonly Side[] = ["linux", "epitaph"];
