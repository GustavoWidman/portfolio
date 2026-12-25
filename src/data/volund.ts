/**
 * The three runs of the volund study. A step is a version the independent reviewer accepted,
 * when its comparison with the original program was complete and how much faster it was. From
 * `trajectories`, `campaigns` and `heldout` (the transfer portfolio) in `data/plot-data.json`
 * of the volund repository.
 */
import { both } from "./types";

export interface Step {
  seconds: number;
  speedup: number;
}

export interface Run {
  steps: Step[];
  /** When the run ended by itself. */
  end: number;
  /** The last version against the original, on inputs kept from the agents. */
  final: number;
}

export const RUNS: Run[] = [
  {
    steps: [
      { seconds: 1696, speedup: 1.706 },
      { seconds: 4439, speedup: 2.291 },
    ],
    end: 4834,
    final: 2.24,
  },
  {
    steps: [
      { seconds: 1358, speedup: 1.284 },
      { seconds: 2783, speedup: 2.153 },
      { seconds: 4205, speedup: 4.551 },
    ],
    end: 4422,
    final: 4.55,
  },
  {
    steps: [
      { seconds: 1057, speedup: 1.277 },
      { seconds: 2376, speedup: 2.234 },
      { seconds: 4704, speedup: 5.596 },
    ],
    end: 5079,
    final: 5.45,
  },
];

/** Speedup of a run after `seconds`: the last accepted version's, 1 before the first. */
export function speedupAt(run: Run, seconds: number): number {
  return run.steps.findLast((step) => step.seconds <= seconds)?.speedup ?? 1;
}

/** The chart: seconds across, times faster up. */
export const TIME_SCALE: [number, number] = [0, 5100];
export const SPEED_SCALE: [number, number] = [0.7, 5.9];
export const SPEED_TICKS = [1, 2, 3, 4, 5];
export const MINUTE_TICKS = [0, 20, 40, 60, 80];

export const VOLUND_WORDS = {
  caption: both(
    "each step is a version the reviewer accepted. the numbers are the final test, on inputs the agents never saw.",
    "cada degrau é uma versão que o revisor aceitou. os números são do teste final, com entradas que os agentes nunca viram.",
  ),
  runs: [
    both("first run", "primeira rodada"),
    both("second run", "segunda rodada"),
    both("third run", "terceira rodada"),
  ],
  start: both("the original program", "o programa original"),
  faster: both("times faster than the original", "vezes mais rápido que o original"),
  scrub: both("time in the runs", "tempo das rodadas"),
};
