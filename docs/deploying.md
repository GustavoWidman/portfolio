# deploying it

the build is a folder of static files plus the configuration of the web server
that serves them. nothing else runs: no app server, no port, no timer.

```bash
bun run build                 # dist/
nix build -L .                # the same in result/, with every check
```

## what's in dist

- `_astro/`: scripts, fonts, images and replay data, under names that change with
  their content.
- `static/`: icons, résumés and `robots.txt`.
- `site/<epoch>/<host>/<lang>/`: one complete tree per release, host and language.
  each has its pages, sitemap, rss, `llms.txt`, a markdown version of every post,
  the texts the search reads and the card curl gets.
- `site/<epoch>/og/`: the link previews of the pages out in that release.
- `site/manifest.json`: the releases with their start times, the hosts and the
  languages. the server configuration is generated from it.
- `caddy/` and `upstreamer/`: that configuration, for either server.

an epoch is the site from one moment on. `e0` starts at the build's reference
time, and every scheduled post starts another one that includes it. the reference
time is `PORTFOLIO_BUILD_TIME` (unix seconds) or the time of the last commit, never
the wall clock, so the same commit always builds the same site.

the host is `main` for the whole site, with the blog under `/blog`, or `blog` for a
domain that only has the blog.

every text file also comes compressed (brotli, zstd and gzip) with an etag for each
version, so the server only has to pick one.

## caddy

a site block imports the snippet with the folder and the kind of host:

```caddyfile
example.com {
	import /srv/portfolio/caddy/portfolio.caddy /srv/portfolio main
}

blog.example.com {
	import /srv/portfolio/caddy/portfolio.caddy /srv/portfolio blog
}
```

to try a build on your own machine, from the project's root:

```bash
caddy run --config dist/caddy/Caddyfile.local   # the site on :4801, the blog on :4802
```

## upstreamer

`upstreamer/main.json` and `upstreamer/blog.json` are the same rules as route
fragments. a virtual host includes one as a step of its route:

```json
{ "include": "/srv/portfolio/upstreamer/main.json" }
```

their paths are absolute. they point at `PORTFOLIO_SERVE_ROOT` when the build has
it, and at `dist/` itself otherwise. the preview works the same way:

```bash
upstreamer run dist/upstreamer/local.json       # the site on :4801, the blog on :4802
```

https, hsts and certificates are left to the server's own configuration in both
cases.

## nixos

the flake exports `nixosModules.default`. it only adds virtual hosts, to caddy
unless told otherwise:

```nix
services.portfolio = {
  enable = true;
  # defaults:
  # proxy = "caddy";
  # domains = [ "guswid.com" "www.guswid.com" "r3dlust.com" "www.r3dlust.com" ];
  # blogDomains = [ "blog.guswid.com" "blog.r3dlust.com" ];
  # virtualHostConfig = "";   # extra caddy directives for every host
};

# settings of one host merge into the same virtual host
services.caddy.virtualHosts."guswid.com".extraConfig = "tls /var/lib/acme/guswid.com/cert.pem /var/lib/acme/guswid.com/key.pem";
```

with `proxy = "upstreamer"` the hosts go to `services.upstreamer.virtualHosts`
instead. import upstreamer's module next to this one. it runs `upstreamer check`
over the whole configuration while the system builds:

```nix
imports = [ upstreamer.nixosModules.default portfolio.nixosModules.default ];

services.portfolio = {
  enable = true;
  proxy = "upstreamer";
};

# www. and blog. share the certificate of the domain
services.upstreamer.virtualHosts = {
  "www.guswid.com".tls.acmeCert = "guswid.com";
  "blog.guswid.com".tls.acmeCert = "guswid.com";
  "www.r3dlust.com".tls.acmeCert = "r3dlust.com";
  "blog.r3dlust.com".tls.acmeCert = "r3dlust.com";
};
```

my own setup is in `hosts/oracle-1/portfolio` of
[my nix config](https://github.com/GustavoWidman/nix).

## a finished build

every release is on my cache for `x86_64-linux`, `aarch64-linux` and
`aarch64-darwin`:

```nix
nix.settings = {
  extra-substituters = [ "https://cache.r3dlust.com?priority=60" ];
  extra-trusted-public-keys = [ "cache.r3dlust.com-1:Wdkf9mes2ued0P7C7CL3Jax1b4KPuJwQpM3h4G/Z+yI=" ];
};
```

follow the `stable` branch, which moves with each release:

```nix
inputs.portfolio.url = "github:GustavoWidman/portfolio/stable";
```

`main` can be ahead of it, and every commit is a different build, even one that only
changes a readme. leave the flake's `nixpkgs` alone (no `follows`). a different nixpkgs is a
different build, and your machine gets to make it.

most of a build is encoding images, so the images of each post are a derivation of
their own (`nix/post-images.nix`), and so is `node_modules`
(`nix/node-modules.nix`). a change to the site rebuilds neither.
