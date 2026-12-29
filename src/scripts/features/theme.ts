/**
 * Colour theme. The state is one value, `light | dark | system`: `data-theme` on <html> holds
 * an explicit choice (mirrored in localStorage `theme`) and its absence means `system`.
 * `[data-theme-toggle]` buttons flip the resolved theme.
 *
 * The page takes the other colours at once, and what is drawn on a canvas reads them again at
 * `themechange`. What a visitor sees is one dissolve of the whole window (`dissolve.ts`).
 */
import { THEME_STORAGE_KEY } from "../../lib/config";
import { dissolve } from "../dissolve";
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
  const ground = getComputedStyle(root).getPropertyValue("--bg").trim();
  const color = themeChoice() === "system" ? undefined : ground;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.dataset.own ??= meta.content;
    meta.content = color ?? meta.dataset.own;
  }
}

/**
 * Runs `flip`, which turns the theme. The strips behind Safari's own bars are not part of the
 * window: they go along with <body>, which fades from the one colour of both (`--was`).
 */
async function change(flip: () => void): Promise<void> {
  const { body } = document;
  const was = getComputedStyle(body).getPropertyValue("--strips");
  await dissolve(() => {
    body.style.setProperty("--was", was);
    root.dataset.dusk = "";
    flip();
    announce();
  });
  delete root.dataset.dusk;
  body.style.removeProperty("--was");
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
  } else void change(() => apply(choice));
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
