/**
 * The gungnir index of eight languages, over all nine models and for each one. An average
 * language scores 100. From `index` in `paper/data/numbers.json` of the gungnir repository,
 * rounded to two decimals.
 */
import { both } from "./types";

/** In the order of their overall score; the scores below follow it. */
export const LANGUAGES = [
  { name: "rust", short: "rust" },
  { name: "go", short: "go" },
  { name: "c++", short: "c++" },
  { name: "c", short: "c" },
  { name: "javascript", short: "js" },
  { name: "typescript", short: "ts" },
  { name: "zig", short: "zig" },
  { name: "python", short: "python" },
];

export interface Model {
  id: string;
  name: string;
  scores: number[];
}

export const OVERALL = [132.96, 117.22, 109, 102.04, 99.57, 94.81, 78.4, 77.53];

export const MODELS: Model[] = [
  {
    id: "luna",
    name: "gpt-6 luna",
    scores: [134.58, 113.74, 109.25, 96.04, 106.12, 99.5, 69.98, 84.26],
  },
  {
    id: "terra",
    name: "gpt-6.1 terra",
    scores: [131.9, 113.2, 104.87, 100.69, 99.59, 97.11, 82.78, 79.23],
  },
  {
    id: "sol",
    name: "gpt-6.1 sol",
    scores: [122.48, 113.65, 105.41, 102.35, 98.62, 98, 87.84, 78.43],
  },
  {
    id: "astra",
    name: "gpt-6 astra",
    scores: [122.15, 114.57, 109.27, 104.63, 96.47, 94.95, 85.87, 79.47],
  },
  {
    id: "haiku",
    name: "claude haiku 5.5",
    scores: [128.32, 116.22, 110.2, 99.06, 102.55, 94.67, 83.83, 75.48],
  },
  {
    id: "sonnet",
    name: "claude sonnet 5.5",
    scores: [136.47, 119.12, 102.27, 113.9, 102.01, 91.2, 81.41, 69.73],
  },
  {
    id: "opus",
    name: "claude opus 5.5",
    scores: [130.76, 122.27, 112.22, 112.11, 89.77, 88.86, 95.87, 65.01],
  },
  {
    id: "nemotron",
    name: "nemotron 3.5 super vl",
    scores: [130.99, 122.78, 122.38, 94.85, 113.57, 98.75, 44.12, 101.61],
  },
  {
    id: "deepseek",
    name: "deepseek v4.1 flash",
    scores: [163.04, 119.9, 106.31, 96.5, 89.69, 90.85, 88.78, 69.94],
  },
];

/** The scale of the chart: the index at its bottom and top. */
export const INDEX_SCALE: [number, number] = [40, 170];
export const INDEX_TICKS = [50, 100, 150];

export const GUNGNIR_WORDS = {
  caption: both(
    "the gungnir index of each language, one line per model. 100 is the average language, higher is better.",
    "o índice gungnir de cada linguagem, uma linha por modelo. 100 é a linguagem média, e mais alto é melhor.",
  ),
  all: both("all nine", "todos os nove"),
  model: both("model", "modelo"),
};
