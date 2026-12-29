/**
 * Colour theme. The state is one value, `light | dark | system`: `data-theme` on <html> holds
 * an explicit choice (mirrored in localStorage `theme`) and its absence means `system`.
 * `[data-theme-toggle]` buttons flip the resolved theme.
 *
 * The page goes from one theme to the other through the light between them (`dusk.ts`), and
 * nothing on it stops or is covered meanwhile. Two events on `document` tell what is drawn:
 * `themechange` comes once, when the styles are those of the other theme and before any of it is
 * seen; `light` comes at every step on the way, the last one included, to read the colours again.
 */
import { THEME_STORAGE_KEY } from "../../lib/config";
import { mix, onFrame, smoothstep } from "../clock";
import { cast, lightNow, settle, shade } from "../dusk";
import { calm, onCalm } from "../motion";
import { closest, store } from "../util";

export type Theme = "light" | "dark";
type ThemeChoice = Theme | "system";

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
  const ground = getComputedStyle(document.body).getPropertyValue("--bg").trim();
  const color = themeChoice() === "system" ? undefined : ground;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.dataset.own ??= meta.content;
    meta.content = color ?? meta.dataset.own;
  }
}

/** How long the change takes, in seconds. */
const DUSK = 0.48;

/** The light of the page: 0 by day, 1 by night, and how much of a change is still to come. */
export const light = { night: 0, left: 0 };

let stop: (() => void) | undefined;
let lift: (() => void) | undefined;

function tell(): void {
  syncHead();
  document.dispatchEvent(new Event("light"));
}

/** The page is in the light of its theme. */
function arrive(): void {
  stop?.();
  stop = undefined;
  settle();
  lift?.();
  delete root.dataset.dusk;
  light.night = resolveTheme() === "dark" ? 1 : 0;
  light.left = 0;
  tell();
}

/** The theme is another one, all at once. */
function announce(): void {
  syncButtons();
  document.dispatchEvent(new Event("themechange"));
  arrive();
}

/** Runs `flip`, which turns the theme, and takes the page there from the light it is in. */
function change(flip: () => void): void {
  if (calm()) {
    flip();
    announce();
    return;
  }
  const from = lightNow();
  const { night } = light;
  stop?.();
  settle();
  lift?.();
  root.dataset.dusk = "";
  flip();
  const to = lightNow();
  lift = shade();
  const end = resolveTheme() === "dark" ? 1 : 0;
  light.left = 1;
  syncButtons();
  document.dispatchEvent(new Event("themechange"));
  cast(from, to, 0);

  let spent = 0;
  let rest = 0;
  // Before everything else in a frame, so that all of it is drawn in the same light.
  stop = onFrame((_, step) => {
    spent += step;
    rest -= step;
    if (spent >= DUSK) return arrive();
    if (rest > 0) return;
    const began = performance.now();
    const share = smoothstep(0, DUSK, spent);
    light.night = mix(night, end, share);
    light.left = 1 - share;
    cast(from, to, share);
    tell();
    // The browser works out the styles for a step. That takes a third of the time at most, and
    // the rest is for what moves.
    void document.body.offsetHeight;
    rest = ((performance.now() - began) / 1000) * 2;
  }, -1);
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
  light.night = resolveTheme() === "dark" ? 1 : 0;
  syncButtons();
  syncHead();
  // Under the system choice the page follows an OS change while open; so does the button.
  system.addEventListener("change", announce);
  onCalm((still) => still && stop && arrive());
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
