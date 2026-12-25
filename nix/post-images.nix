# Every file a build makes of the images in `blog/`, encoded ahead of it: most of the work of
# building the site is AVIF. Each post has a derivation of its own that depends on its images, on
# sharp and on `image-files.ts` alone, so nothing else ever encodes them again.
{
  lib,
  stdenv,
  runCommand,
  symlinkJoin,
  copyPathToStore,
  fetchFromGitHub,
  fetchgit,
  fetchurl,
  bun,
  npm,
}:
let
  tarballs = npm.packages {
    inherit
      copyPathToStore
      fetchFromGitHub
      fetchgit
      fetchurl
      ;
  };
  tarballOf =
    name:
    tarballs.${
      lib.findSingle (lib.hasPrefix "${name}@") (throw "bun.lock has no ${name}")
        (throw "bun.lock has several versions of ${name}")
        (lib.attrNames tarballs)
    };

  # sharp and everything it loads.
  sharp = runCommand "portfolio-sharp" { } (
    lib.concatMapStrings
      (name: ''
        mkdir -p $out/node_modules/${name}
        tar -xzf ${tarballOf name} -C $out/node_modules/${name} --strip-components=1
      '')
      [
        "sharp"
        "@img/sharp-${npm.platform}"
        "@img/sharp-libvips-${npm.platform}"
        "@img/colour"
        "detect-libc"
        "semver"
      ]
  );

  encoder = lib.fileset.toSource {
    root = ../.;
    fileset = lib.fileset.unions [
      ../scripts/encode-images.ts
      ../src/lib/markdown/image-files.ts
    ];
  };

  imagesOf =
    slug:
    let
      images = builtins.path {
        name = "${slug}-imgs";
        path = ../blog + "/${slug}/imgs";
      };
    in
    runCommand "portfolio-images-${slug}"
      {
        nativeBuildInputs = [ bun ];
        env = lib.optionalAttrs stdenv.hostPlatform.isLinux {
          # sharp's binary links libstdc++ and libgcc_s.
          LD_LIBRARY_PATH = lib.makeLibraryPath [ stdenv.cc.cc.lib ];
        };
      }
      ''
        cp -R ${encoder}/. .
        ln -s ${sharp}/node_modules node_modules
        bun scripts/encode-images.ts --out $out ${images}
      '';

  posts = lib.filter (slug: builtins.pathExists (../blog + "/${slug}/imgs")) (
    lib.attrNames (builtins.readDir ../blog)
  );
in
symlinkJoin {
  name = "portfolio-images";
  paths = map imagesOf posts;
}
