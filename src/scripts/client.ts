/**
 * The site's only deferred module: a registry of features. Each entry is a selector and
 * the `init` of one feature module, which runs only when the page contains a match, so a
 * feature costs nothing on pages without its elements. Features own their elements and
 * talk to each other through exported functions and document events (`themechange`,
 * `mailcopied`), never through each other's DOM.
 */
import { init as bar } from "./features/bar";
import { init as code } from "./features/code";
import { init as countdown } from "./features/countdown";
import { init as language } from "./features/language";
import { init as mail } from "./features/mail";
import { init as replay } from "./features/replay";
import { init as reveal } from "./features/reveal";
import { init as scroll } from "./features/scroll";
import { init as still } from "./features/still";
import { init as theme } from "./features/theme";

const FEATURES: readonly (readonly [selector: string, init: () => void])[] = [
  ["[data-theme-toggle]", theme],
  ["a[data-lang-switch]", language],
  ["body", scroll],
  ["[data-bar]", bar],
  ["[data-reveal]", reveal],
  ["[data-copy-mail]", mail],
  ["[data-still]", still],
  ["[data-copy-code]", code],
  ["[data-countdown]", countdown],
  ["figure[data-replay]", replay],
];

for (const [selector, init] of FEATURES) {
  if (document.querySelector(selector)) init();
}
