<div align="center">

<a href="https://guswid.com">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/river-dark.svg">
  <img src="docs/river-light.svg" alt="gustavo widman in large letters, and a river drawn in dashes that bends around the name, with a red salmon swimming in it">
</picture>
</a>

# portfolio

one river from its source to the sea, with a salmon in it.

[![guswid.com](https://img.shields.io/badge/live-guswid.com-12454f)](https://guswid.com)
[![release](https://img.shields.io/github/v/release/GustavoWidman/portfolio?label=release&color=12454f)](https://github.com/GustavoWidman/portfolio/releases/latest)
[![license: mit](https://img.shields.io/badge/license-mit-12454f)](LICENSE)

</div>

this is my site: who i am, what i've built, and [a blog](https://guswid.com/blog).
the home page is a river. it starts behind my name, runs past the projects and
the papers, and ends in the sea, where my email address is. a salmon follows you
the whole way down. it's drawn in characters, like the water and most of what
moves here.

underneath, it's a pile of static files. there's no app server and no framework
javascript. every page is in english and in portuguese at the same address, in
light and in dark, and can be read without any javascript at all.

<p>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/coeus-dark.webp">
  <img src="docs/coeus-light.webp" width="49%" alt="coeus on the site: seven servers drawn in characters around a mast, six on v41 and one, in red, on v42">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/norn-dark.webp">
  <img src="docs/norn-light.webp" width="49%" alt="norn on the site: a tree drawn in characters, with services on its branches and their dns records at the ends of its roots">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/shimeji-dark.webp">
  <img src="docs/shimeji-light.webp" width="49%" alt="shimeji on the site: a cluster of mushrooms drawn in characters above the hash of the word shimeji and a small bar chart">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/sea-dark.webp">
  <img src="docs/sea-light.webp" width="49%" alt="the end of the site: the open sea, the moon or the sun on the water, and my email address">
</picture>
</p>

## things to try

- **change a letter** under [shimeji](https://guswid.com/#shimeji). the marks on
  the mushrooms are drawn from the lsh-256 hash of the word, so all of them move.
- **deploy something** on [coeus](https://guswid.com/#coeus). one server goes
  first, and the others wait to see if it survives.
- **misspell a search.** `cmd+k` or `/` finds the posts from any page, and
  `bluetoth homkit` still gets you to the one about bluetooth lights.
- **switch the theme** at the end of the page. the sun on the water turns into
  the moon.
- **still the water,** down there too, stops everything that moves. if your
  system asks for less motion, it starts out still.
- **ask for it in a terminal:**

```text
$ curl -L guswid.com

                                                                        | ||
  gustavo widman                                                        | ||
  systems engineer obsessed with rebuilding the wheel.                  | ||
  because why not?                                                        |||
  software engineer @ azion, an edge computing platform.               |
                                                                      //  | |
  work                                                                  /\
  upstreamer  a really fast reverse proxy in rust.                     /||\
  epitaph     a kernel in rust that runs linux programs faster         ||||
              than linux itself.                                      '||||'  \
  surtr       a bootloader that's nice to look at.                  |  \|||\  \
  bifrost     one command makes a local port public. for a while.   |   \|||
  coeus       deployment for a fleet of machines.                  /|    \|/   \
  phoebe      monitoring with no central server.                   /      |    |
  norn        dns that lives next to the service that needs it.   / /    /|\   |
  shimeji     korea's standard hash functions, in pure rust.          | /|||   |
```

that goes on down to the sea, in color. agents get their own version too: there's
an [llms.txt](https://guswid.com/llms.txt), and a post comes as markdown to
whoever asks for `text/markdown`.

## how it works

### the water

the text is the river's bank. a script measures the page, lays a course between
the paragraphs, and a worker solves how the water runs through it, once per
layout. webgl then draws the current in characters, on a canvas that scrolls with
the page. the salmon's position is a place along that river, so it can't end up
on land, however fast you scroll.

everything that moves shares one frame loop, and the loop sleeps when nothing on
screen needs it. a picture only runs while you can see it.

### the weight

opening the home page takes about 130 kB, and scrolling all the way to the sea
takes it to about 190 kB, pictures and fonts included. the pictures are code, and
the fonts are cut down to the characters the site uses. the styles are inside the
page, so the first thing you see needs a single request.

### one address, many pages

the build writes a whole copy of the site for every language, for the blog's own
domain, and for every scheduled post. the web server picks one of them per
request:

```mermaid
flowchart LR
  request([a request]) --> release["the newest release<br>whose time has come"]
  release --> host["guswid.com or<br>blog.guswid.com"]
  host --> language["english or<br>portuguese"]
  language --> reader{"who's asking?"}
  reader -->|a browser| page[the page]
  reader -->|curl| card[the river in text]
  reader -->|an agent| markdown[markdown]
```

so a post dated next tuesday is already built, inside a copy of the site that
starts next tuesday. nothing has to run that day. the clock passes and the server
starts using the other folder.

the rules for all that are generated for [caddy](https://caddyserver.com) and for
[upstreamer](https://github.com/GustavoWidman/upstreamer), from the same data.
mine is served by upstreamer, on a machine running
[epitaph](https://github.com/GustavoWidman/epitaph-os). i wrote both of those, so
if the site is down there's really only one suspect.

## running it

you need [bun](https://bun.sh):

```bash
git clone https://github.com/GustavoWidman/portfolio && cd portfolio
bun install
bun run dev        # http://localhost:4321

# the real thing, in dist/. about a minute, most of it images
bun run build

# serve that build the way production does: the site on :4801, the blog on :4802
caddy run --config dist/caddy/Caddyfile.local
```

[docs/deploying.md](docs/deploying.md) has the rest: what's in `dist/`, the nixos
module, and how to get a finished build from my cache.

## making it yours

it's MIT, so take the river, or all of it. what's mine is in a few places:

- `src/data/` is everything the site says about me and my projects, with both
  languages side by side.
- `src/i18n/` is the rest of the words: buttons, headings and labels.
- `blog/<slug>/` is a post, as `en.mdx` and `pt.mdx` with its images next to it.
- `src/lib/config.ts` has the name, the domains and the time zone.
- `typst/` and the pdfs in `public/` are my résumé. please don't apply for jobs
  with it.

the river measures whatever text it finds, so it runs around your name just as
well.

## hacking on it

```bash
bun run check      # types
bun run lint
bun run format

# after a build
bun run check:search     # what searches find, typos included
bun run check:meta       # titles, link previews and structured data of every page
bun run check:routes     # every address through caddy, before and after a scheduled post

nix flake check    # all of that but the routes, which ci runs through both servers
```

[AGENTS.md](AGENTS.md) is the long version, for agents and for patient people: how
every part works and the rules it follows.

`main` only changes through pull requests. each one raises the version in
`package.json`, or is labeled `no-release`. a new version on `main` is built for
three systems, pushed to my cache and tagged.

```text
blog/          the posts, their images and their session replays
docs/          deploying it, and the pictures above
nix/           the build, in pieces that don't rebuild each other
public/        icons and résumés
scripts/       the checks, and the script that draws the river at the top
src/
  components/  pages and their parts, one still picture per project
  data/        what the site says, and the numbers behind its charts
  lib/         posts, markdown, routes, feeds, and what agents and curl get
  og/          link previews, with their own bit of river
  scripts/     what runs in the browser: river, salmon, sea, stage, search
  styles/      plain css, one file per area
typst/         the résumé's source
```

---

no salmon were harmed. one was given a frame budget.
