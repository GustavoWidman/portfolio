import { both } from "./types";
import type { Localized } from "./types";

/** What to know before reading a post, shown above it. */
export interface PostNote {
  /** Rich text (`components/home/Rich.astro`); `[words](project)` links to the project below. */
  text: Localized;
  /** Id of the project on the home page. */
  project: string;
}

/** By post slug. */
export const POST_NOTES: Readonly<Record<string, PostNote>> = {
  upstreamer: {
    text: both(
      "heads-up: this is about the old version of upstreamer, from when it was a toy project. [the current one](project) has come a long way since.",
      "aviso: este texto é sobre a versão antiga do upstreamer, de quando ele era um projeto de brinquedo. [a versão atual](project) já foi muito além.",
    ),
    project: "upstreamer",
  },
};
