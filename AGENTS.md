# AGENTS.md

Guidelines for AI coding agents working in this repository.

## Project Overview

Personal portfolio and blog of Gustavo Widman, built as a fully static site with Astro 7 and TypeScript and served directly by Caddy or upstreamer (no application process). The home page is one river from its source to the sea: opening, about, career, work, research, writing and contact; the blog has an opening and a search of its own and renders the posts in `blog/`. The river, the salmon that follows the reader and the sea run through every page. Everything a visitor reads is lowercase. Every page exists in English and Portuguese at the same URL (the web server picks the variant), with light/dark themes and no framework JavaScript.

## Toolchain

- **Package Manager**: `bun` - used for all package management and scripts
- **Site generator**: `astro` (static output, no adapter)
- **Build Orchestrator**: `nix` - used for production builds and deployment
- **Linting**: `oxlint`
- **Formatting**: `oxfmt` (configured in `.oxfmtrc.json`; `blog/` and fixtures are never formatted)

## Commands

```bash
bun run dev           # astro dev; main-host URLs (/, /blog, /blog/<slug>, ...) are mapped to the newest epoch
bun run build         # static build into dist/ (see "Build output")
bun run check         # astro check (TypeScript, .astro files)
bun run check:headings  # built heading ids vs scripts/fixtures/heading-ids.json (run after build)
bun run check:dates   # publication-date assertions, default TZ and TZ=UTC
bun run check:meta    # head tags, JSON-LD and Open Graph images of every built page (run after build)
bun run check:routes  # Caddy route matrix on dist/ + epoch gate on dist-routes/ (run after build; needs caddy)
bun run check:search  # what the search of the posts finds, in both languages (run after build)
bun run check:replays # replay model assertions, plus every built replay figure against its data (after build)
bun run check:glide   # swipes acted out against the place the stage works out between two reports of the scroll
bun run check:salmon  # how the salmon follows visitors and what it does at sea, acted out in windows of many sizes
bun run check:routes --server upstreamer  # the same matrix through upstreamer ($UPSTREAMER or upstreamer on PATH)
bun run og:preview    # render every Open Graph card into dist-og/ (template review, no build)
bun scripts/river-banner.ts <dir>   # the opening as an animated SVG, light and dark, for readmes: docs/ here, and the GitHub profile
bun scripts/encode-images.ts --out <dir> blog/*/imgs  # every file of the post images, for a build with PORTFOLIO_IMAGES=<dir>
bun scripts/replay-from-gungnir.ts <trial dir> --out blog/<slug>/replays/<name>.json --meta … --quote …
                      # session replay of one released gungnir trial (see "Session Replays")
caddy run --config dist/caddy/Caddyfile.local   # preview: main host :4801, blog host :4802 (from the project root)
upstreamer run dist/upstreamer/local.json      # the same preview through upstreamer
bun run lint          # oxlint
bun run format        # oxfmt
nix build -L .        # production build via the Nix flake
```

`PORTFOLIO_BUILD_TIME` (unix seconds) sets the build reference time; without it the build uses the latest committer time of `jj log -r @-` (every parent of a merge, then `git log -1`). The wall clock is never used. `PORTFOLIO_EXTRA_POSTS_DIR` adds a directory of extra posts (`<slug>/<lang>.mdx`, no local images; replay files resolve against the post's own directory) for tests. `PORTFOLIO_SERVE_ROOT` (an absolute directory) is where the build will be served from, written into the upstreamer fragments; without it they name the absolute path of `dist/`. `PORTFOLIO_IMAGES` names a directory written by `scripts/encode-images.ts`: the build takes every post image from it, encodes none, and fails when one is missing.

### Testing

No test framework is configured; checks are standalone scripts in `scripts/`. When adding a test framework, ask the user which one to use.

## Build Output

```
dist/
  _astro/                 the client module and its chunks, the subset fonts, optimized images,
                          replay data (`<name>.<hash>.json`) (immutable)
  static/                 files from public/ (favicons, résumé PDFs, robots.txt)
  site/manifest.json      epochs (name, start), hosts, languages, machine file names, og images
  site/<epoch>/og/        Open Graph images released in that epoch (served at /og/<file>)
  site/<epoch>/<host>/<lang>/
      index.html, blog/index.html, blog/<slug>/index.html   (host "main")
      index.html, <slug>/index.html                         (host "blog")
      404.html, sitemap.xml, llms.txt, llms-full.txt, _curl.txt, search.json,
      _md/blog.md, _md/blog/<slug>.md, blog/rss.xml (main) | rss.xml (blog)
  caddy/portfolio.caddy   generated Caddy snippet (see "Web Server")
  caddy/Caddyfile.local   local preview config importing the snippet
  upstreamer/main.json, upstreamer/blog.json
                          generated upstreamer route fragments (see "Web Server")
  upstreamer/local.json   local preview config including the fragments
  **/<file>.{br,zst,gz}   precompressed sidecars of every html/css/js/json/xml/txt/md/svg file
                          in _astro/, static/ and the trees (Brotli 11, zstd 19, gzip 9)
  **/<file>.etag          content-hash ETag sidecars for site/ and static/, sidecars included (not og/)
```

- **Epochs**: `e0` is the site at the build reference time; every later post release starts another epoch with that post included. The web server serves the newest epoch whose start has passed.
- **Hosts**: `main` (guswid.com, r3dlust.com, www.) has the blog under `/blog/`; `blog` (blog.guswid.com, blog.r3dlust.com) has it at `/`. Blog-tree links to the portfolio are absolute `https://guswid.com/...`.
- **Languages**: `en` and `pt` trees; the web server picks one per request (`?lang` > cookie `portfolio_lang` > `Accept-Language` pt* > en).
- **Open Graph images**: `portfolio-<lang>.png`, `blog-index-<lang>.png` and `<slug>-<lang>.png` (1200x630) are rendered once after the build and written into every epoch where their page exists, so the image of a scheduled post is not reachable before its release.

## Deployment

- **Nix Configuration**: `/Users/r3dlust/GitHub/nix/hosts/oracle-1/portfolio/default.nix`
- **Server**: Caddy (default) or upstreamer serves `dist/` directly.
- **NixOS module** (`nixosModules.default`): `services.portfolio = { enable; proxy; package; domains; blogDomains; virtualHostConfig; }`. It only adds virtual hosts and enables their server by default. With `proxy = "caddy"` (the default) it adds `services.caddy.virtualHosts`, each importing the generated snippet with `import <package>/caddy/portfolio.caddy <package> main|blog`; per-host directives such as `tls` go in `services.caddy.virtualHosts.<host>.extraConfig`, which NixOS merges with the module. With `proxy = "upstreamer"` it adds `services.upstreamer.virtualHosts`, each with the single route step `{ include = "<package>/upstreamer/main.json"; }` (or `blog.json`); per-host settings such as `tls.acmeCert` go in the same virtual hosts. The host must import upstreamer's NixOS module (an assertion says so), which runs `upstreamer check` over the config when the system is built; the flake has no upstreamer input, and defines the upstreamer virtual hosts only when `services.upstreamer` is declared, since defining an undeclared option fails evaluation even under a false `mkIf`. `virtualHostConfig` is Caddy configuration and must stay empty with upstreamer. There is no service, port or runtime Bun; setting the removed `port`/`host` options fails evaluation with a migration message.
- **Production URLs**:
  - Portfolio: `r3dlust.com`, `www.r3dlust.com`, `guswid.com`, `www.guswid.com`
  - Blog only: `blog.r3dlust.com`, `blog.guswid.com`

## Web Server

`dist/caddy/portfolio.caddy` is generated from `dist/site/manifest.json` by `src/caddy/snippet.ts`, and `dist/upstreamer/{main,blog}.json` by `src/upstreamer/fragment.ts`, from the same rule data in `src/lib/serving.ts` (headers, cache and Vary values, content types, internal paths, redirect and negotiation patterns, the paths that differ per host kind). Both are written by the Astro integration `caddyConfig()`, the last one in `astro.config.ts`, which also writes the precompressed and ETag sidecars; `bun scripts/caddy.ts [dist]` regenerates all of them in a finished build. A rule changes in `src/lib/serving.ts` (or `src/lib/agents.ts`), so both servers follow it. A Caddy site block imports the snippet with `import <dist>/caddy/portfolio.caddy <dist> main|blog`. It implements, in order:

- epoch selection (`expression int({time.now.unix}) >= <start>` per epoch) and language selection (`?lang` > cookie `portfolio_lang` > first `Accept-Language` tag `pt*` > `en`), giving the tree `<dist>/site/<epoch>/<host>/<lang>`;
- markdown negotiation (rules in `src/lib/agents.ts`) on the blog index and posts, served in place from `_md/`;
- 301s: blog host `/blog[/<path>]` to `/<path>`, trailing slashes, `index.html` (query kept; paths with a backslash or a control character are refused, so no `Location` can read as `//host`);
- `/_astro/*` (immutable), `/og/*` (per epoch), `public/` files from `static/`, then the tree: `.mdx`/llms routes, negotiated markdown, the curl card (`curl/*` on `/`, plus `/index` on main), `try_files {path}/index.html {path}`;
- headers: content types for html/md/txt/rss/sitemap, `Cache-Control` (`private, no-cache` for the tree and its 404 pages: one URL answers in several languages, epochs and formats, so shared caches must not store it even where they ignore `Vary`; 1 h for static and OG; immutable for `_astro`), `Vary` (`Cookie, Accept-Language`, plus `User-Agent, Accept` where negotiation applies), security headers, no `Server` or `Last-Modified` (Nix store mtimes are constant; validation uses the `.etag` sidecars);
- `handle_errors 404` with the tree's `404.html`;
- `file_server` sends the precompressed sidecars, Brotli first, then zstd, then gzip (browsers weigh br and zstd equally, and Brotli 11 is the smallest of the three for every file of the site); each encoding has its own ETag and answers `If-None-Match` with 304. `encode zstd gzip` only compresses what has no sidecar. Sidecar paths (`*.etag`, `*.br`, `*.zst`, `*.gz`) are 404.

The upstreamer fragments implement the same list as route steps, one fragment per host kind, so the host-kind tests of the snippet are decided when the fragment is generated. Epoch gates are `after` matchers; upstreamer reads its clock once per second, so a release goes live up to a second after its start. upstreamer's `path` matcher is case-sensitive where Caddy's is not, so a path differing only in case from a rewritten path (`/BLOG` with markdown wanted, `/Index` for curl) is not rewritten under upstreamer.

HSTS and TLS are left to the deployment. `bun run check:routes [--dist <dir>] [--server caddy|upstreamer]` asserts the whole matrix with real requests, including both sides of an epoch gate and posts whose language versions are released at different times (fixture posts in `scripts/fixtures/scheduled-posts/`, built into `dist-routes/`). It also checks `wantsMarkdown()` against the same negotiation table as Caddy, and that every tree has a post page exactly where it has the post's markdown, in the same language.

## Version Control

- **VCS**: `jj` (Jujutsu) - NOT git. Use `jj` commands for all version control operations
- **Default branch/bookmark**: `main`

### Commit Workflow

Before starting any new feature or individual code change: 0. Check current repository state with `jj status`

1. Optionally create a new commit to segment changes if the current state is dirty using `jj new`
2. Optionally describe the planned changes: `jj describe -m "[DESCRIPTION]"`

After completing a feature:

1. Bump version in `package.json` (the flake and the footer of every page read it from there)
2. Commit the changes: `jj commit -m "[COMMIT_MESSAGE]"`

`main` only changes through a pull request (see "Checks and Releases").

### Viewing History

```bash
jj history -n 5            # Show last 5 commits
jj history -n 10           # Show last 10 commits
```

### Commit Message Style

**IMPORTANT**: Before creating a commit, run `jj history -n 5` to review recent commit messages and match the established style:

- Use conventional commits format: `type(scope): description`
- Common types: `feat`, `fix`, `refactor`, `chore`, `docs`, `style`, `test`
- Keep descriptions lowercase, concise, and in imperative mood
- Example: `refactor(blog): restructure posts to use bundled images`

### Keeping AGENTS.md Updated

**IMPORTANT**: After any change that affects project structure, workflows, or conventions:

1. Update `AGENTS.md` to reflect the change
2. Commit AGENTS.md changes separately with: `jj commit -m "docs(agents): [description]"`
3. Do not bump version for AGENTS.md-only changes; their pull request is labeled `no-release`
4. Examples of changes requiring AGENTS.md updates:
   - New directories or file structure changes
   - New commands or scripts
   - Changes to build/deployment process
   - New dependencies or tooling changes
   - Modified conventions or patterns

### Restrictions

- Push a branch of your own and open a pull request from it: `jj bookmark create <type>/<name> -r @-`, then `jj git push --bookmark <type>/<name>`
- **NEVER** move or push `main`: it only changes by merging a pull request
- **NEVER** move, push or delete a bookmark you did not create

## Checks and Releases

- **`main`** is protected by a ruleset: a pull request, linear history and passing checks. Pull requests are merged by rebase and their branches deleted.
- A pull request raises the SemVer version in `package.json`, or carries the `no-release` label and leaves it alone (`version-check.yml`).
- **`check.yml`** runs side by side what a pull request must pass: `commits` (conventional commits), `source` (types, lint, format), `nix <system>` (the package and the checks evaluated from it, on each system) and `routes caddy` and `routes upstreamer` (`check:routes` through each server; upstreamer on aarch64-linux, as in production). A new check goes in the flake, and in the `builds` of one of these jobs. A new job is added to the required checks of the ruleset.
- **`release.yml`** runs when `main` gets a version with no release. It reuses the pull request's check of the same tree (an artifact named after the tree), builds the site for each system, publishes it to `cache.r3dlust.com` as the pin `portfolio-<system>`, then tags `v<version>`, writes the release and moves the `stable` branch to it. The cache accepts only this workflow on `main`; the rule is in `hosts/oracle-1/niks3` of the nix configuration.
- **`stable`** is the newest release, and its ruleset only lets it move forward. Every commit builds a site of its own (the build time is the commit's) and only releases are in the cache, so a host follows `github:GustavoWidman/portfolio/stable`, with this flake's own `nixpkgs`: no `follows`. **NEVER** push `stable`: only `release.yml` moves it.
- `.github/actions/nix` restores the flake's `node-modules` and `images` from the cache of GitHub Actions and `.github/actions/nix/save` stores them when either changed. `cache.r3dlust.com` is small and slow, so it only holds finished sites.

## Code Style Guidelines

### Formatting (oxfmt)

- **Indentation**: 2 spaces
- **Linting**: oxlint with recommended rules enabled
- Run `bun run lint`, `bun run format` and `bun run check` before committing significant changes

### TypeScript

- **Strict mode**: Enabled (`astro/tsconfigs/strict`)
- Always use `import type` for type-only imports
- Use explicit return types for exported functions
- Prefer interfaces for object types, types for unions/primitives

### Imports Organization

Order imports as follows (separated by blank lines):

1. Node built-ins (`node:fs`, `node:path`)
2. Astro virtual modules and third-party packages (`astro:content`, `shiki`)
3. Relative imports (`../lib/config`)
4. Type imports (`import type { X }`), last in each group

Example:

```typescript
import { readFileSync } from "node:fs";

import { getCollection } from "astro:content";

import { computeEpochs } from "./epochs";
import type { Language } from "./config";
```

### Astro Components

- Pages are generated from `src/pages/site/[epoch]/[host]/[lang]/[...path].astro` (HTML) and `[...file].ts` (machine files); page bodies live in `src/components/pages/`, the sections of the home page in `src/components/home/`, the pictures of the projects and papers in `src/components/art/`, the parts of the blog in `src/components/blog/`.
- Define a `Props` interface in the frontmatter of each component.
- All user-facing strings come from `src/i18n/` via `t(lang)`; content data lives in `src/data/*.ts` with both languages side by side: `profile`, `experience` (the career path), `projects` (the work section, in order), `research` (papers), `post-figures` (a post's list figure and key figures), `post-notes` (what to know before a post, shown above it), `highlights` (the words lit in a post's excerpt), `start-here` (the posts the blog puts forward), one file per chart with the numbers and their source, and `types` (`Localized`, `Text`, `pick`, `text`).
- A caption or a hint says only what the page does not show already: a unit, a condition of the measurement, a fact the reader cannot see. It does not describe the picture above it or how the site works.
- Paragraphs of the home page and post notes are rich text (`home/Rich.astro`): `[words](name)` links to what the component names, `[words](#id)` to a place on the page, `*words*` are lit in salmon. A paragraph has one or two lit phrases at most.
- Everything written on the site is lowercase, in both languages: headings, sentences, names, dates, titles in `<title>`. The body of a post keeps the case it was written in; its title and excerpt are shown lowercase. Machine-readable data (JSON-LD, `AUTHOR`) keeps proper case.
- A link that leaves the site opens in a new tab, in components and posts alike: spread `newTab(href)` (`src/lib/urls.ts`) on every `<a>` whose address may be on another host. Links from the blog host to the portfolio stay in the tab.
- Dates are formatted at build time with `formatDate`/`formatDateTime` (`src/i18n/index.ts`), always in `SITE_TIMEZONE`.
- Markup must work without JavaScript, and with JavaScript on but the client module blocked: a picture's markup is a complete static version of it, and whatever a module would finish also reaches its final state through CSS alone. Behaviour goes in feature modules under `src/scripts/features/` (see "Client Script"); the inline head script (`src/scripts/head.ts`) stays under 1 KB.
- A module imported in the frontmatter of a component runs in the build, where there is no `window`: it must not import `clock`, `motion` or anything else that touches the browser when it loads.
- Write explicit spaces (`{" "}`) between inline elements on separate lines; HTML compression removes the newline.

### Styling

- Plain CSS in `src/styles/`, one file per area:
  - `global.css`: every page. Tokens, fonts, base elements, shared pieces (`.frame`, `.sep`, `.hl`, `.ul`), the bar at the top, the end of the page, motion, print.
  - `home.css`: the sections of the home page and the work stage. `river.css`, `sea.css`: the two waters. `art/<name>.css`: one per picture, found by a glob.
  - `blog-home.css`: the first page of the blog. `blog.css`: posts (with their print rules). `post-list.css`: post rows, on the home page and the blog index. `quirks.css`: the 404 page.
  - `search.css`, `look.css`: the search and the image viewer, imported by their scripts and fetched with them.
- `Base.astro` inlines the stylesheets into two `<style>` elements in the head (`?inline` imports): `SHELL_STYLES`, the same on every page, and `PAGE_STYLES`, those of the page kind, which following a link replaces. The first paint needs no request after the page itself. Every page is rendered by one route module, so a stylesheet imported from a component would be merged into one file served to all pages. A new stylesheet is added to `PAGE_STYLES`, never imported from a component.
- Colors are tokens on `:root`, redefined for `[data-theme="dark"]` and for `prefers-color-scheme: dark` without an explicit `data-theme="light"`, on screens only: a page prints dark on white in either theme. `--water` and `--water-2` draw, `--salmon` is the one accent: the subject of a picture, one key value and focus. A project's ground is `--tint`, made from `--tint-l` and `--tint-c` (per theme) and the panel's `--hue`. The `--screen-*` tokens (the screen of a session replay) are dark in both themes and become paper in print.
- Every font size of running text is a `--fs-*` token. Layout uses `--maxw`, `--gx` (page gutter), `--gut` and `--bar` (height of the bar).
- Fonts are Onest (variable) for text and Commit Mono for code and for everything drawn in characters, self-hosted `woff2` files from `@fontsource*`, declared in `global.css` and preloaded in `Head.astro`. No page requests another origin. The Open Graph renderer reads the package files (`OG_FONTS` in `src/og/template.ts`).
- `fontSubsets()` (`src/integrations/font-subsets.ts`) subsets the files before Vite runs (harfbuzz and woff2 in WebAssembly; the text font keeps its layout features, the monospaced one does not, they are more than half of its size) to printable ASCII, every character of the text files in `src/` and `blog/`, and what Intl writes for dates in both languages; an alias makes the stylesheet and the preloads use the subsets. After the build it fails if any page, stylesheet or script uses a character the full fonts have and the subsets lack.
- Code listings are coloured from tokens too (`--t-kw`, `--t-ty`, `--t-str`, `--t-num`, `--t-com`, `--t-attr`, light and dark values in `global.css`): `CODE_THEME` in `src/lib/markdown/code.ts` maps TextMate scopes to `var(--t-*)`, so one Shiki theme serves both color schemes.
- Touch layouts (up to 720px wide) give every control outside running text a hit area of at least 40px each way, without overlapping a neighbour's; `.ul` links get theirs from a `::before`.
- iOS Safari draws its bars over the page: a scene that must fill the window is `100lvh` high, its text stays within `100svh`. The strips behind its bars take the background of the bar at the top and of `<body>`, but only from the element itself, and not from one with a `backdrop-filter`. Whoever covers the window with another colour says so with `claimGround()` (`src/scripts/ground.ts`). A layer that is fixed to the window for a moment ends above its lower edge (`.pens`): while one touches it, Safari shows a single colour behind its lower bar instead of the page.
- An app on an iPhone may open a link in a window of its own and lay its buttons over the page without a word: `env(safe-area-inset-bottom)` stays 0 there. The head script marks such a window with `data-app` on `<html>` (its user agent does not name Safari), and the footer leaves room for the buttons.
- Print: the projects are one below the other; the bar, the end of the page, canvases, tables of contents, copy buttons and prev/next are hidden and code wraps instead of scrolling.

### Motion

- `src/scripts/clock.ts` is the one animation frame loop of a page. Modules subscribe with `onFrame(run, order, signal?)` (scrolling 0, stage 1, pictures 2, river 3, sea 4) and unsubscribe while off screen; the loop sleeps when nobody is subscribed. A frame has 8 ms on a 120 Hz screen: a frame reads layout before it writes, allocates nothing it can keep, and a picture that only drifts draws every other frame of such a screen (`pace()` in `art/pace.ts`).
- Long preparation is cut into slices with `breather()`, `brisk()` or `idler()` (`src/scripts/spare.ts`). Calls on a 2D canvas cost Safari more than they seem to, since another process carries them out and the page gets no frame while that is behind: note them with `owe(calls)`.
- `src/scripts/motion.ts` says whether things move: `calm()` is true under `prefers-reduced-motion` and after "still the water" in the footer (`data-still` on `<html>`, kept for the browser session). Everything that animates asks it and listens with `onCalm`; a picture then draws one composed still.
- One block in the motion section of `global.css` turns every CSS animation and transition off under `prefers-reduced-motion: reduce`. Start states of entrance animations go inside `@media screen and (prefers-reduced-motion: no-preference)`, so printing shows final states.
- Scrolling (`features/scroll.ts`): Lenis glides the wheel, driven by the page's clock; a finger keeps the system's scrolling. It exports `glide()` and `jump()`; places are reached through `travel()`.
- Theme change (`features/theme.ts`, `dusk.ts`): everything changes color where it is, over half a second, and nothing on the page stops or is covered. The tokens are interpolated by the script and set on `<body>`, one step per frame at most, before anything is drawn. Not on `<html>`: a custom property that changes there makes Safari restyle the whole page (10 to 14 ms a step on the home page), on `<body>` it takes about 1 ms, with the parts out of sight left out of it (`shade()`). Two events on `document` tell what is drawn: `themechange` once, when the styles are those of the new theme and before any of it is seen, and `light` at every step, the last one included, to read the colors again. `light.night` is how far the light is, from 0 (day) to 1 (night). `data-dusk` on `<html>` turns the page's own transitions off meanwhile. With motion off, and when the system changes its theme, the page changes at once.
- The page paints its text over the river, so an effect on text (`washOut`, `writeIn` in `travel/lines.ts`, `rewrite` in `travel/rewrite.ts`) is a mask on the element that holds the lines. Safari masks no inline box, and a mask ends with the box of its element: `blocks()` goes up to a box that is not inline, and a title set tighter than its letters has room for them in its padding. Such an element has no background of its own, which the mask would cut into strips: the background goes on a box around it.

### Pages and Travel

- Following a link inside the site replaces `<main id="content">` and the page's own `<style>`; the bar, the river with the salmon, the sea and the footer stay (`src/scripts/travel/`). A module is therefore loaded once and serves many pages: it registers with `feature(selector, start)` (`src/scripts/page.ts`), and what it starts outside the page's own elements takes `page.signal`, which is aborted when the visitor leaves. What stays from page to page listens with `onPage`.
- `travel/index.ts` answers links, the history and the hash. A place up to a window and a half away is glided to. For one further away, and for another page, the text is washed out, the river goes under in rapids (`river/surge.ts`) with the salmon in it, and the new place comes up out of them with the salmon where it belongs there. The footer stays from page to page, but what of it is in the window is washed out and written in with the rest. With motion off both change at once. Every link works without the script. A trip that is given up before the new page is there gives the old one back (`stay()` in `visit()`).
- The site puts the window back itself (`scrollRestoration` is `manual`): the entry of the history holds the place, an inline script at the end of `Base.astro` goes there after a reload, and the stage corrects it with the project the visitor was at. A page that has just been opened at a place kept there, or at its end (`#contact`), is held at it while it takes its size, until the visitor does something (`hold()` in `travel/index.ts`).
- `travel/pages.ts` fetches a page when a pointer rests on its link or a finger touches it. `travel/letters.ts` carries a title (`data-title="<slug>"`) that is on both pages from one place to the other; a title pressed outside the page gets a stand-in (`src/scripts/stand-in.ts`).
- Changing the language fetches the same page in the other one. On the home page, and in the bar and the footer of every page, `retell()` (`travel/retell.ts`) makes the tree say what the other says, element by element, so listeners, state and pictures stay; elsewhere `<main>` is replaced. A piece of art goes on as it is: at the `retell` event `retellable()` gives it the texts and attributes its script has not changed, and `Art.retell` says again what the script wrote. It starts over from its new markup only when that has another shape. `rewrite()` (`travel/rewrite.ts`) shows it: a stretch of water runs through every line, first through those nearest to the button, and the old letters go under in front of it while the new ones come up behind it. Texts beside each other, such as the links of the bar, share one stretch, and a word takes at least half a second however short it is. The page has its new words at once, behind masks. The old ones lie over it as copies of just the elements that held them (`.ghost`), so everything else goes on, and a picture whose place has changed glides there. In a picture, `data-foot` marks what stands on its lower edge and goes along with that, and `data-words` the words that are hidden from a screen reader but change with the language. A trip ends all this at once (`depart` on `document`). What was being read keeps its place in the window (`anchor()` in `features/language.ts`; on the stage it is the track that is held, since the stage itself stays with the window), and `languagechange` on `document` follows, at which the stage measures itself again. The river keeps its place in the window until its new course is solved, and then the old one fades into it (`hold()` in `river/index.ts`).

### Home Page

- **River** (`src/scripts/river/`, `River.astro`), on every page: `survey.ts` reads the page and a course per page kind (`courses/`) lays the river through it. `[data-bank]` elements are its banks and `[data-reach]` spacers are where it has room to cross. Each reach is solved once per layout in one of two workers (`solve.ts`, with the still water of `settle.ts`: multigrid and conjugate gradients, so what is left at the end does not depend on the size of the reach) and drawn with WebGL (`water.ts`) on two canvases that lie on the page, one below the other, and scroll with it. Safari shows a picture drawn with WebGL up to a fifth of a second after a style set together with it, so a canvas that moved in sight would hold its old picture in the wrong place: the one the window has left goes ahead of it (`sheets.ts`, `turns.ts`), and nobody sees either move. On the blog's first page a few of its lines carry the titles of the posts (`words.ts`). The last reach is the mouth (`courses/mouth.ts`): it comes in from the side the river left the text on, and `land` keeps its water below everything written. The survey reads `#content` alone, since the copy of the page in its last language lies beside it while the words change. `meet()` joins the lines of two reaches that overlap outside the window, so the salmon never has to jump from one to the next.
- **Salmon**: `swim.ts` moves it, `chain.ts` is its body, `fish.ts` its characters, and `body.ts` draws it on a small canvas that lies on the page, in a layer that ends where the page does (a canvas below the end would make the page longer). Its state is a place along the river's evened line and a small distance aside of it, so it is in the water wherever it is. One rule says where it goes: it swims the way the visitor scrolls, always nose first. `Route` holds, for every position of the scroll, a place on the line, and there is one wherever all of the salmon can be seen between the bar and the lower edge of the window (`CLEAR`). It makes for that place with limits on speed and acceleration, and lets the water carry it while the place is behind it. It turns round once the visitor has come back a twelfth of the window (`BACK`), one turn at a time and always in sight, in a hairpin (`HAIRPIN`): the head bends back along the body, every part behind it goes round the same bend, and both arms of it lie along the stream, a third of the body apart, so that it stays in all but the thinnest water. Beside a side of the window it turns to the inside. Where the window has no place for it, it swims on out of sight, and it comes in again from behind, for a place the window will not leave at once. It goes under or comes up nose first (`surface.ts`, as at sea) only where the way out is far or the river runs along the edge. A page that rests may have it leave by the nearer way, or turn back when the side of the window cuts it. On a trip it shows as much as its river does: it goes under with the water and lies in its place at the end of the trip before the window has come to rest there (`place()`). A change to its behaviour is a change to this rule, never a case for one place or one swipe; `check:salmon` acts out visitors against it. While Safari on iOS folds its bar away or brings it back (the first swipe, and every one that turns round) it tells the script the scroll only nine times a second, so nothing in the river may be given a place in the window: it would leave its water until the next report. For half a second it stays drawn where it was left, since the window may be back there before the script hears of it. A browser that folds its bars makes the window higher than it was when the river was laid: `Route` knows that height from the `100lvh` of `.pool` and from the window itself (`fold()`), for what is in sight and for where the page ends. The work section covers it.
- **Out to sea** (`voyage.ts`): the river does not end for the salmon. `passage()` lays a lane from the last of its water into the round about the reflection, which `sea/light.ts` leaves dark water for on every side, and `Route` leads the salmon down it as down the river. Once there it is on its own (`Voyage`): it swims its round, goes under and comes up again once by itself when the page is at its end and once more for whoever copies the address, and finds back to the lane when the visitor scrolls up. At sea it is drawn on a second canvas, in the footer (`Body`). `tide.ts` is what river and sea tell each other: the sea says whether its water has come to the screen, and draws the splashes and the water that parts round the body it is told of. It draws no fish of its own.
- **Stage** (`src/scripts/stage/`, `Work.astro`, `Panel.astro`): the work section shows one project at a time. The track is as long as its projects, the stage stays put, and the scroll position decides everything, so it runs backwards too. Between two projects `Shore` draws the edge of the rising water and `Crossing` the salmon that swims across it. With a finger one swipe turns one project (`data-walk` on `<html>` turns scroll snapping on only inside the stage: on the root it shortens every other swipe on iOS); a stop before the first project and one after the last let a swipe leave. What the stage draws follows `glide.ts`, not `scrollY`: between two of Safari's reports it works out the place from the finger, and after it from the way iOS brings a page to a stop. The stage is longer than the projects one below the other, so whenever it changes size, starts or stops it takes the reader back to their place (`note()` and `keep()`), and it leaves that place in the history entry for a reload or a way back. A stop between two projects settles by itself after a wheel or key. An arrow (`data-onward`) comes up once a project has been whole for two seconds, goes as soon as the page moves on, and leads to the next project, or to what follows the stage after the last one. In a window up to 720px wide the names and the arrow give way to the water itself: that of the next project waits at the foot of the window (`WAITS`), also behind Safari's bar, with its name in it. The name rides up with the water, uncovers its page and ends as the title (`ride()`). After the last project it is the page that shows there, so the river comes out at `[data-leave]` and `.adopt` moves up under the stage. Without the script, with motion off or in a window under 540px high, the projects are ordinary screens one below the other.
- **Prompt** (`Adopt.astro`, `features/prompt.ts`), after the projects: a prompt a visitor gives to an agent of their own, which reads `llms.txt` and the repositories, and says which projects fit what the visitor has and which habits are worth taking. It is shown in full. Pressing it anywhere copies it, as does its button, which is there only with a clipboard.
- Links to the work and to a project (`#norn`) are answered by the stage: `travel/index.ts` dispatches a cancelable `whereis` event on the target, and the stage puts the resting position in `detail.top`.
- **Pictures** (`src/scripts/art/`): a piece is a folder with an `index.ts` exporting `mount(root, env)`, a component with `data-art="<name>"` and a stylesheet, all found by globs. The host (`art.ts`) loads a piece when it comes within a screen of the window; those on the stage are made ready one after another, in idle moments, once the stage is that near. It runs a piece only while visible and passes `shown` (0 to 1) as it arrives and leaves. An entrance that takes its own time hurries when the scroll is ahead of it (`hurry()` in `art/lsh/`), so it is over soon after the page comes to rest. One that loses its WebGL context goes back to its markup and starts over from it, so a piece need not handle that; on paper the markup takes its place too. Canvases read their colors through `ink.ts`, again whenever `Art.theme` is called: at every step of a change of theme, with `env.night` between 0 and 1. A piece whose colors take long to change says so with `slow`: it gets the new ones once, and its last picture goes out above the new one. Shader programs are linked with `link()` (`art/link.ts`), which never stops the page to wait for the compiler; water drawn in characters shares its sprite and its ink with the river (`art/letters.ts`). A picture that moves in every cell is printed on the graphics chip by `press()` (`art/press.ts`): the piece says in GLSL how much ink lies where and in which color, and the press picks the characters. The text stills in the markup of such a piece (`still*.txt`) are its own cells, read back once.
- **Stills**: the markup of a piece is a complete picture. Large SVG stills have the class `drawn` and are hidden while the script is expected to replace them; `keep()` (`data-kept`) shows them when a piece cannot start, and CSS does so when the client module never arrives.
- **WebGL**: get a context with `webgl(canvas, options)` (`art/link.ts`) and mark the canvas `data-blank` in the markup, which hides it until then. Safari gives no WebGL context to a canvas it has painted, even an empty one, and reports no error. A page may have 16 contexts in Safari, those of pictures that were left count until they are collected, and one more takes the context drawn longest ago away for good, without a `webglcontextrestored`. So whatever lives longer than one picture (the two canvases of the river, shores, sea) starts over on the blank canvas `onLoss()` puts in the place of the old one, once it is near the window (`onSight()`, `src/scripts/sight.ts`).
- **Sea** (`src/scripts/sea/`, `Sea.astro`): the end of every page, the river's mouth with the reflection of the moon (dark) or the sun (light), where the salmon goes (see Out to sea). It runs after the river, whose frame says where the body is. Safari on iOS draws nothing of a page below its end, behind its floating bar, but the background of `<body>`: the water goes down into one colour there (`sunk()` in `water.ts`), and the sea claims that colour for the lower end of the window.

### Client Script

- `src/scripts/client.ts` is the module of every page. What stays from page to page starts here once (`theme`, `language`, `scroll`, `travel`, `bar`, `mail`, `menu`, `still`, the keys of the search); what belongs to a page is registered with `feature` (`code`, `countdown`, `look`, `prompt`, `replay`).
- Each feature is a module in `src/scripts/features/` exporting `init`. Features own their elements and reach each other only through exported functions and document events (`themechange`, `light`, `languagechange`, `mailcopied`). Shared helpers are in `src/scripts/util.ts`.
- Theme state is one value, `light | dark | system`: `data-theme` on `<html>` holds an explicit choice (mirrored in localStorage `theme`), its absence means `system`. The button follows an OS change under `system`.
- A page restored from the back/forward cache (`pageshow` with `persisted`) re-applies the stored theme and reloads when the language cookie no longer matches it.
- With cookies refused, the language switch navigates to `?lang=` so the choice still holds for that page.
- River and sea are chunks of every page; the stage and the pictures belong to the home page. The search loads when its field, its button or its key is near, the image viewer when a pointer or the focus is on a post image, the replay player when a replay figure comes within a screen of the viewport. `astro.config.ts` puts what two or more chunks share into one `shared` chunk, and replaces Vite's dynamic-import preload helper with a plain call. `distLayout()` names the files a page's scripts import in `<link rel="modulepreload">`, so the browser asks for all of them at once.
- **Bar** (`features/bar.ts`): on the home page it stays away while the page is at its top, and comes with the first scroll, a pointer near the top edge or the keyboard. A finger asks for it with a tap where it would be, or by pulling the page down although it is at its top (`features/beckon.ts`): only a pull that begins there counts, once the page has rested, so that one swipe too many on the way up does not. Without a script it scrolls away with the page.
- 404 page (`NotFoundPage.astro`): the river crosses under the text (`courses/lost.ts`) and goes on to the sea. It is a page like the others: links leave it and lead to it without a load, and the language changes in place. An inline script, which `takeMain()` (`travel/pages.ts`) also runs in a page that was fetched, shows the requested path and the nearest post (edit distance over the slugs of the hidden posts in its markup) before the first paint.

### Naming Conventions

- **Files**: PascalCase for components (`PostCard.astro`), kebab-case for modules (`post-render.ts`)
- **Functions**: camelCase (`formatDate`, `renderMarkdown`)
- **Constants**: SCREAMING_SNAKE_CASE for globals (`SITE_URL`, `PROJECTS`)
- **Types/Interfaces**: PascalCase (`Language`, `Post`, `PageMeta`)

### Error Handling

- Use TypeScript's strict null checking
- Provide fallback values for optional data
- Handle undefined/null explicitly with optional chaining (`?.`) or nullish coalescing (`??`)

### Exports

- Named exports for modules; Astro components are default exports by nature.

## Directory Structure

```
/
├── .github/                 # workflows, their scripts, and the action that installs nix
├── astro.config.ts          # static build, asset naming, integrations
├── readme.md                # for a first visit: what the site is, how to run it, how to reuse it
├── docs/                    # deploying.md (dist/, both servers, the NixOS module, the cache), and the readme's pictures
├── blog/<slug>/             # posts: en.mdx, pt.mdx, imgs/, replays/ (never modified by tooling)
├── public/                  # copied to dist/static/
├── scripts/                 # standalone checks (+ fixtures/), og-preview.ts, encode-images.ts, replay-from-gungnir.ts, compile-resumes.sh
├── src/
│   ├── content.config.ts    # `blog` collection (custom loader + zod schema)
│   ├── content/             # loader.ts, schema.ts, source.ts (file reading, frontmatter)
│   ├── data/                # site content and measured figures, EN and PT side by side
│   ├── i18n/                # en/ and pt/ (chrome, home, blog, search, quirks), index.ts: t(), date formatting
│   ├── integrations/        # font-subsets, dist-layout (dist/static, 404.html, modulepreload, manifest), og-images, caddy, dev-routes
│   ├── caddy/               # snippet.ts (Caddy config generator), write.ts (dist/caddy/*, precompressed and ETag sidecars)
│   ├── upstreamer/          # fragment.ts (upstreamer route fragments, local config), write.ts (dist/upstreamer/*)
│   ├── og/                  # Open Graph images: template.ts (the look), render.ts (satori + resvg), images.ts
│   ├── lib/
│   │   ├── config.ts        # site constants (SITE_URL, SITE_TIMEZONE, languages, hosts)
│   │   ├── publication-date.ts, epochs.ts, posts.ts, release.ts, routes.ts, urls.ts, seo.ts
│   │   ├── markdown/        # render.ts (unified + GFM), code.ts (Shiki), tables.ts, breaks.ts (breaks in listings), hold.ts (breaks in
│   │   │                    # running text), images.ts, image-files.ts and
│   │   │                    # image-service.ts (their encoding), replays.ts
│   │   ├── machine/         # llms, feeds (sitemap, RSS), curl.ts (curl card) and curl-water.ts (its river), search.json, files.ts (endpoint wiring)
│   │   ├── agents.ts        # AI User-Agent list and markdown negotiation rules
│   │   └── serving.ts       # web-server rule data shared by the Caddy and upstreamer generators
│   ├── layouts/Base.astro
│   ├── components/          # Head, SiteHeader, SiteFooter, River, Sea, ResumeMenu, SearchField,
│   │                        # PostCard, PostRow, ScheduledCard, Toc, pages/, home/, art/, blog/
│   ├── pages/site/[epoch]/[host]/[lang]/
│   ├── scripts/             # head.ts (inline), client.ts and page.ts (every page), clock.ts, motion.ts, dusk.ts, spare.ts,
│   │                        # ground.ts, sight.ts, util.ts, features/, travel/, river/, sea/, search/, stage/ and art/ (home
│   │                        # page), replay.ts and look.ts (chunks), replay-model.ts
│   └── styles/              # global.css, river.css, sea.css, home.css, art/, blog-home.css, blog.css, post-list.css,
│                            # search.css, look.css, quirks.css
├── typst/                   # résumé sources
└── nix/                     # bun.nix (patched Bun), npm.nix, node-modules.nix, post-images.nix
```

## Curl Card

- `curl -L guswid.com` (Cloudflare redirects http to https) gets the site as text (`src/lib/machine/curl.ts`): the opening, the projects, the newest posts and the addresses, from the same data and strings as the pages. `curl-water.ts` lays the words on a sheet of 80 columns and lets the river run beside them, from its source to the sea with the moon in it, and the salmon swim up. The bed follows the ends of the lines, so the words can change freely.
- Colors are from the 256 color palette, which every terminal has, and are readable on a dark and on a light ground. Names and titles carry their address as an OSC 8 link.

## Blog Home

- `BlogIndexPage.astro`: an opening that names the newest post, with the river, where the titles of the posts drift, the search on it, three posts to start with (`src/data/start-here.ts`) and all posts by year.
- The search (`src/scripts/search/`): cmd+k (ctrl+k) and `/` anywhere, the button in the bar, and the field on the blog's first page. `keys.ts` is part of the client module and loads the rest when one of them is near, together with `search.json` of the page's language (`src/lib/machine/search.ts`: titles, tags, headings, excerpts and texts of the released posts, without listings). `find.ts` ranks words in any order, begun or misspelled, with or without accents. `box.ts` is the combobox, `palette.ts` the search over any page, `surface.ts` its line of water. `bun run check:search` asserts what queries find on the built files.

## Blog Rendering

- A post is one 640px column that code, images and replays reach 24px past, with the contents at its side from 1161px up (`blog/toc.ts` marks the section being read) and folded above the text below that. In a wide window the river runs beside the text; in a narrow one it crosses above the title and before every section.
- Listings (`src/lib/markdown/code.ts`): text and output wrap, a drawing (a tree, a table of characters) scrolls, code wraps under its own indentation on a phone and scrolls elsewhere. `features/code.ts` shows a wrap button where a line is wider than its listing and remembers the choice for every listing. A wrapped line breaks at the places `breaks.ts` gives it and never inside an operator or a short name. Any box that scrolls sideways has `data-more` while something is left to its right, and fades there over `--more`. The text of a listing is exactly the post's, line breaks included.
- Tables (`src/lib/markdown/tables.ts`): a column of numbers is aligned on the decimal, a column of ranges on the word between its ends, a column of colors shows them, and the column that is the measure of the table is drawn as lines of water. A paragraph before a table that ends with a colon names it. In the browser a table that fits its place (`data-fits`) keeps its head under the bar while its rows go by, and a wider one scrolls under its first column.
- Inline code breaks between words; a longer name breaks only at its joints, and a short compound (`12-byte`) stays on one line (`hold.ts`).
- Posts are CommonMark + GFM with YAML frontmatter (`title`, `date`, `excerpt`, `tags`); they are not compiled as MDX and math is not enabled.
- Heading ids come from github-slugger over the heading text (inline code included), deduplicated per document; `scripts/check-heading-ids.ts` guards all of them.
- h2 and h3 are numbered in document order. The number is an empty `<a class="heading-number" href="#id" data-number="2.1" aria-label="2.1">` before the heading text, drawn by CSS, so the heading's text stays the post's own. h4 to h6 wrap their text in `a.heading-anchor`.
- Images carry `width`, `height` and an inline `aspect-ratio`, so their box is reserved even when the file fails to load.
- Local images (`./imgs/<file>`) are resolved through `virtual:post-images` (only referenced files are imported) and optimized to AVIF/WebP `srcset`s (`image-files.ts` says which files are made and encodes them, `image-service.ts` is the Astro image service that asks for them); SVG files are served as-is via `<img>`. A GIF stays the `<img>` inside a `<picture>` whose `<source type="image/webp">` is its lossless animated WebP (same frames, delays and loop; made by `postImagesPlugin` and cached under Vite's cache directory), unless the WebP would not be smaller.
- Every post image is `loading="lazy"`: a post opens with its title, excerpt and text, so the first image is below the first viewport and no image is the largest paint.
- An image on a line of its own becomes `<figure>` with its title, else alt text, as caption. One with more in it than the column shows is a link to its largest version (`data-look`; `data-small` when a wide window shows all of it), which the viewer (`src/scripts/look.ts`) opens over the page at a size it can be read at, held at the point that was pressed. Images that are dark themselves (`data-dark`, measured in the build) are not dimmed by the dark theme.
- A fenced block with the language `replay` is a session replay, not a listing (see "Session Replays").

## Session Replays

A replay plays a coding agent's session in a post: every shell command, the compiler errors and the agent's own words scroll through a screen, with a barcode of the session (a tick per command, red for a failed build), counters and the author's notes.

````markdown
```replay ./replays/zig-bigint.json
Caption of the figure, any number of lines.

20: A note, shown from command 20 on while the replay plays.
112: Another note.
```
````

- The block stays readable in the markdown served to agents: the info string names the file, `<n>: <text>` lines are notes, every other line is the caption. Notes are per language; the data is shared.
- Data lives in `blog/<slug>/replays/<name>.json`, format version 1 (`src/scripts/replay-model.ts`): `meta` (strings shown in the head), `minutes`, `result` (`passed`/`total` hidden tests), `events` (`c` command on one line, `e` first compiler error, `f: 1` for a failed build) and `quotes` (`at`, verbatim `text`, optional `mark`). `bun scripts/replay-from-gungnir.ts` writes one from a trial of the released gungnir records, counting failed builds as the paper does.
- `virtual:post-replays` (`src/lib/markdown/replay-refs.ts`) validates every referenced file and emits it minified as `_astro/<name>.<hash>.json`; `src/lib/markdown/replays.ts` builds the figure at rest (the end of the session, the result, every note), which is all a page without the player shows.
- The player (`src/scripts/replay.ts`, loaded by `features/replay.ts`) starts by itself when six tenths of the screen are in view, never under reduced motion; it pauses when less than a quarter is and resumes on return, or goes back to its rest if it had hardly begun. Play/pause, the barcode (a range input over it, arrows step a command) and the notes (each seeks to its command) take over. Controls appear only with `data-ready`, a session in progress has `data-active`.
- A session plays in about half a minute whatever its length (`schedule()`), slow for the first commands and holding on every command with a note or a quote.

## Internationalization

- Supported languages: English (`en`), Portuguese (`pt`); UI strings in `src/i18n/`, content in `src/data/`.
- Strings are split by area: `src/i18n/en/{chrome,home,blog,search,quirks}.ts` and the same files under `pt/`. Each file exports one object of top-level dictionary keys; `index.ts` spreads them into one dictionary per language, so a top-level key belongs to exactly one area. The English object is the shape: each `pt` file is typed as `Widen<typeof en>` (`src/i18n/types.ts`), so a key missing from or only present in one language fails `bun run check`.
- The same URL serves both languages; the web server selects the tree. `<html lang>` matches the served tree, except on a post page that shows the other language version (see Scheduled Blog Posts).
- The EN/PT toggle is a `?lang=` link; with JavaScript it also stores the choice (localStorage and the `portfolio_lang` cookie, shared across the apex and `blog.` hosts) and changes the words of the page in place (see "Pages and Travel"). On the site's domains the cookie carries `Domain=`; a host-only `portfolio_lang` cookie next to it would be sent first and win on the server, so the toggle and the head script remove it.

## Page Metadata

- `src/lib/seo.ts` builds a `PageMeta` per page (title, description, canonical, Open Graph image, markdown alternate, JSON-LD); `src/components/Head.astro` renders it with the RSS alternate, Open Graph and Twitter tags.
- What describes a page (title, canonical, Open Graph, Twitter) comes before the inlined styles in the head: Slack reads only the first 32 KB of a page for its preview. `check:meta` asserts it.
- The icons in `public/` are linked with a version (`ICONS` in `Head.astro`), which goes up when they change: browsers keep an icon for as long as its address stays the same.
- Canonical URLs always use `https://guswid.com` with the blog under `/blog`, on both hosts. The plain URL is that of the English page, `?lang=pt` that of the Portuguese one (`canonical.*(…, lang)` in `src/lib/urls.ts`), and each names the other with `hreflang`; a post released in one language names none. `og:url`, JSON-LD, the feeds and the sitemap use the same URLs. 404 pages are `noindex` without a canonical URL.
- JSON-LD: home has `Person`, `WebSite` and `ProfilePage`; the blog index has `Blog` (listing the released posts) and `BreadcrumbList`; posts have `BlogPosting` and `BreadcrumbList`. `serializeJsonLd()` escapes `<`.
- Open Graph cards (`src/og/`): `images.ts` decides which cards exist and what they say, `template.ts` how the text is laid out (satori) and which course the river takes, `river.ts` draws the water as SVG with the solver, the characters and the salmon of `src/scripts/river/`. The lines of the text are stones the water parts round. The card of a post has the headings of its sections drifting in the river, that of the blog the titles of the posts released at the build reference time. The name of a card seeds its course, so it looks the same in every build. `bun run og:preview` draws all of them in seconds.
- Chats and social networks keep a picture for as long as its address stays the same: raise `OG_VERSION` in `src/lib/urls.ts` when the look of the cards changes.
- `llms.txt` and `llms-full.txt` (`src/lib/machine/llms.ts`) tell the home page from `src/data/`, then the posts.
- `bun run check:meta` validates all of the above on the built `dist/`, including that each epoch has exactly the Open Graph images of its released pages.

## Scheduled Blog Posts

- A post whose release instant is after the epoch start is absent from that epoch: no page (404), no markdown, llms, sitemap, feed or curl entry. The blog index shows it as a "coming soon" card with a countdown that reloads the page at zero.
- Each language version has its own date. A slug is available once any version is released; a tree serves its own language when that version is out, else the released one (`src/lib/release.ts`). Pages, listings, per-post markdown, feeds and the curl card all use this rule; a post page renders entirely in the language of the version it shows.
- Date-only metadata releases at site-local midnight. For an exact release, use a quoted ISO timestamp with an explicit offset (e.g. `date: '2026-10-21T16:00:00-03:00'`).
- Use `getPublicationDate()`, `formatDateValue()` and `isScheduled()` from `src/lib/publication-date.ts`.
- Regression assertions: `bun run check:dates`.

## Build Notes

- Nix builds use the patched Bun runtime from `nix/bun.nix` (1.4.4 or newer). The flake exports `packages.<system>.bun` and `overlays.default` for consumers, for `aarch64-darwin`, `aarch64-linux` and `x86_64-linux`.
- `packages.node-modules` is `bun.lock` installed (`nix/node-modules.nix`, through bun2nix), without the binaries of other platforms (`nix/npm.nix`). `packages.images` is every file of the post images (`nix/post-images.nix`), one derivation per post that depends on its images, sharp, `scripts/encode-images.ts` and `src/lib/markdown/image-files.ts`, which therefore import nothing else. A new version of the site rebuilds neither.
- `packages.default` is the static `dist/` (no executables): `bun --bun run build` runs over those two with `PORTFOLIO_BUILD_TIME = self.lastModified` and `PORTFOLIO_SERVE_ROOT=$out`, then `check:headings`, `check:meta`, `check:dates`, `check:replays`, `check:glide`, `check:salmon` and `check:search` run before install. On Linux the build sets `LD_LIBRARY_PATH` to libstdc++/libgcc_s for the prebuilt sharp and resvg modules. `checks.<system>.source` runs the types, lint and format checks. `checks.<system>.scheduled-posts` is the site with the fixture posts, for `check:routes`. `checks.<system>.caddy-config` validates the generated Caddy snippet with `caddy validate`. `checks.<system>.module-eval` evaluates a NixOS host with each `proxy` (upstreamer's options from a stub) and checks the virtual hosts, the assertions, and that every included fragment exists in the package.
- The source of the site is filtered to `package.json`, `astro.config.ts`, `tsconfig.json`, `src/`, `blog/`, `public/` and `scripts/`; files needed by the build must be in one of them (and tracked, for `nix build .`).
- `astro build` runs under Node or Bun (`bun --bun x astro build`) with the same output, except that Node's ICU puts thin spaces around the en dash of a date range where Bun puts plain spaces, and the gzip sidecars differ byte for byte (different zlib builds). Sharp is needed at build time only. Font subsetting uses `harfbuzzjs` and `wawoff2` (WebAssembly, no native code); precompression uses `node:zlib` (Brotli and zstd are built into Node and Bun).
- `bun.lock` must stay at `lockfileVersion: 1`: `bun2nix` (postinstall) does not read version 2. Do not delete the lockfile; `bun install` keeps the existing version.
- Dependency updates must refresh both `bun.lock` and `.bun.nix` (`bun install` runs `bun2nix -o .bun.nix`).
