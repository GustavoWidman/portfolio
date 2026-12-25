# The packages of `bun.lock`, installed. The result is one path, so a machine that finds it in a
# cache downloads no npm package.
{
  lib,
  stdenvNoCC,
  writeText,
  bun2nix,
  npm,
}:
let
  # Without the fields an install does not read, so a new version of the site keeps this path.
  packageJson = writeText "package.json" (
    builtins.toJSON {
      inherit (lib.importJSON ../package.json) name dependencies devDependencies;
    }
  );
in
stdenvNoCC.mkDerivation {
  name = "portfolio-node-modules";

  nativeBuildInputs = [ bun2nix.hook ];
  bunDeps = bun2nix.fetchBunDeps { bunNix = npm.packages; };
  # Files instead of links into the cache, which the result would otherwise keep alive.
  bunInstallFlags = [
    "--linker=isolated"
    "--backend=copyfile"
    "--frozen-lockfile"
  ];
  dontRunLifecycleScripts = true;

  unpackPhase = ''
    runHook preUnpack
    cp ${packageJson} package.json
    cp ${../bun.lock} bun.lock
    runHook postUnpack
  '';
  buildPhase = ":";
  installPhase = "cp -R node_modules $out";
  dontFixup = true;
}
