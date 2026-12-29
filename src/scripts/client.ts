/**
 * The one module every page asks for. What stays from page to page (the bar, the theme, the
 * language, scrolling, travelling) starts here once; what belongs to a page is registered with
 * `feature` and starts on every page that has an element for it.
 *
 * Features own their elements and talk to each other through exported functions and document
 * events (`themechange`, `light`, `languagechange`, `depart`, `mailcopied`), never through each other's DOM.
 */
import { init as bar } from "./features/bar";
import { init as code } from "./features/code";
import { init as countdown } from "./features/countdown";
import { init as language } from "./features/language";
import { init as look } from "./features/look";
import { init as mail } from "./features/mail";
import { init as menu } from "./features/menu";
import { init as prompt } from "./features/prompt";
import { init as replay } from "./features/replay";
import { init as scroll } from "./features/scroll";
import { init as still } from "./features/still";
import { init as theme } from "./features/theme";
import { feature } from "./page";
import { init as search } from "./search/keys";
import { init as travel } from "./travel";

for (const start of [theme, language, scroll, travel, bar, mail, menu, still, search]) {
  try {
    start();
  } catch (error) {
    reportError(error); // one broken feature does not take the others with it
  }
}
// Tells the styles that the bar has its script.
document.documentElement.classList.add("live");

feature("[data-copy-code], .table-wrap", code);
feature("[data-countdown]", countdown);
feature("figure[data-replay]", replay);
feature("[data-look]", look);
feature("[data-prompt]", prompt);
