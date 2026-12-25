/**
 * Colour theme. The state is one value, `light | dark | system`: `data-theme` on <html> holds
 * an explicit choice (mirrored in localStorage `theme`) and its absence means `system`.
 * `[data-theme-toggle]` buttons flip the resolved theme.
 *
 * The light changes like at dusk: the colour tokens go from their old to their new values and
 * the page is never covered or held still. What is drawn on a canvas reads the new colours at
 * `themechange` and fades by itself (`dusk.ts`).
 */
import { THEME_STORAGE_KEY } from "../../lib/config";
import { duskTiming, sleep } from "../dusk";
import { calm } from "../motion";
import { spare } from "../spare";
import { closest, store } from "../util";

export type Theme = "light" | "dark";
type ThemeChoice = Theme | "system";

const COLOURS =
  "bg bg-sheet bg-code bg-inset hover rule rule-2 fg fg-prose fg-2 fg-3 water water-2 salmon salmon-wash fault t-kw t-ty t-str t-num t-com t-attr".split(
    " ",
  );
const NUMBERS = ["tint-l", "tint-c"];

const root = document.documentElement;
const system = matchMedia("(prefers-color-scheme: dark)");

function themeChoice(): ThemeChoice {
  const explicit = root.dataset.theme;
  return explicit === "light" || explicit === "dark" ? explicit : "system";
}

/** The theme a choice shows; `system` follows the OS preference. */
export function resolveTheme(choice: ThemeChoice = themeChoice()): Theme {
  if (choice !== "system") return choice;
  return system.matches ? "dark" : "light";
}

function syncButtons(): void {
  const pressed = String(resolveTheme() === "dark");
  for (const button of document.querySelectorAll<HTMLElement>("[data-theme-toggle]")) {
    button.hidden = false;
    button.setAttribute("aria-pressed", pressed);
  }
}

/** The browser's own bars, where it takes their colour from the page's head. */
function syncHead(): void {
  const color = themeChoice() === "system" ? undefined : tokens()["--bg"];
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.dataset.own ??= meta.content;
    meta.content = color ?? meta.dataset.own;
  }
}

/**
 * On the way the ground passes through the blue of the hour between day and night, and the
 * words change sides while it is there, so they can be read all the time.
 */
const GROUNDS = /^--(bg|rule)/;
const WORDS = /^--(fg|t-)/;
const HOUR = "#4b6a70";

/** What a token is at each moment of the change, from 0 to 1. */
function way(name: string, from: string, to: string): [moment: number, value: string][] {
  const start: [number, string] = [0, from];
  const end: [number, string] = [1, to];
  if (GROUNDS.test(name))
    return [
      start,
      [0.48, `color-mix(in oklab, ${HOUR} 78%, color-mix(in oklab, ${from}, ${to}))`],
      end,
    ];
  if (WORDS.test(name)) return [start, [0.42, from], [0.54, to], end];
  return [start, end];
}

/** The animated tokens as they are now. */
function tokens(): Record<string, string> {
  const style = getComputedStyle(root);
  const read = [...COLOURS, ...NUMBERS].map((name) => {
    return [`--${name}`, style.getPropertyValue(`--${name}`).trim()] as const;
  });
  return Object.fromEntries(read);
}

let known = false;
/** Tells the browser what the tokens are, so that it can go from one value to another. */
function register(): void {
  if (known) return;
  known = true;
  for (const name of COLOURS)
    CSS.registerProperty({
      name: `--${name}`,
      syntax: "<color>",
      inherits: true,
      initialValue: "transparent",
    });
  for (const name of NUMBERS)
    CSS.registerProperty({
      name: `--${name}`,
      syntax: "<number>",
      inherits: true,
      initialValue: "0",
    });
}

let dusk: Animation | undefined;
let wake: (() => void) | undefined;

/** Runs `flip`, which turns the theme, and lets the page go there from the colours it has. */
function change(flip: () => void): void {
  if (calm() || !("registerProperty" in CSS)) {
    flip();
    announce();
    return;
  }
  register();
  const from = tokens();
  // Turned back half way, it goes straight there.
  const straight = "dusk" in root.dataset;
  dusk?.cancel();
  wake?.();
  wake = sleep();
  root.dataset.dusk = "";
  flip();
  announce();
  const to = tokens();
  const moments = new Map<number, Record<string, string>>();
  for (const name of Object.keys(to))
    for (const [moment, value] of way(straight ? "" : name, from[name]!, to[name]!))
      moments.set(moment, { ...moments.get(moment), [name]: value });
  const frames = [...moments].sort(([a], [b]) => a - b);
  dusk = root.animate(
    frames.map(([offset, values]) => ({ offset, ...values })),
    duskTiming,
  );
  const mine = dusk;
  mine.finished.then(
    () => {
      if (mine !== dusk) return;
      delete root.dataset.dusk;
      wake?.();
    },
    () => undefined,
  );
}

/** Tells what is drawn to read its colours again. */
function announce(): void {
  syncButtons();
  syncHead();
  document.dispatchEvent(new Event("themechange"));
}

function apply(choice: ThemeChoice): void {
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
  store(THEME_STORAGE_KEY, choice === "system" ? undefined : choice);
}

function setTheme(choice: ThemeChoice): void {
  if (resolveTheme(choice) === resolveTheme()) {
    apply(choice);
    announce();
  } else change(() => apply(choice));
}

/** The choice stored by this or another page of the site. */
function storedChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : "system";
  } catch {
    return themeChoice();
  }
}

export function init(): void {
  syncButtons();
  syncHead();
  // Every style on the page is worked out again after this, so not while someone waits.
  if ("registerProperty" in CSS) void spare().then(register);
  // Under the system choice the page follows an OS change while open; so does the button.
  system.addEventListener("change", announce);
  // A page shown again from the back/forward cache takes a choice made on another page since.
  addEventListener("pageshow", (event) => {
    if (!event.persisted || storedChoice() === themeChoice()) return;
    apply(storedChoice());
    announce();
  });
  document.addEventListener("click", (event) => {
    if (closest(event, "[data-theme-toggle]"))
      setTheme(resolveTheme() === "dark" ? "light" : "dark");
  });
}
