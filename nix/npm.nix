# The npm packages `bun.lock` pins, as `bun2nix` writes them to `.bun.nix`: an attribute
# `<name>@<version>` for each. A lockfile lists the native binaries of every platform, over a
# gigabyte of them, so those of another one than the host's are left out.
{ lib, stdenvNoCC }:
let
  inherit (stdenvNoCC.hostPlatform) isDarwin isAarch64;

  systems = "android|darwin|freebsd|linux|linuxmusl|openharmony|wasm32|webcontainers|win32";
  nameOf = attr: lib.head (builtins.match "(@?[^@]+)@.*" attr);
in
rec {
  # How native packages name what they were built for: `@img/sharp-linux-x64`,
  # `@rolldown/binding-linux-x64-gnu`.
  platform = "${if isDarwin then "darwin" else "linux"}-${if isAarch64 then "arm64" else "x64"}";

  packages =
    {
      copyPathToStore,
      fetchFromGitHub,
      fetchgit,
      fetchurl,
    }@fetchers:
    lib.filterAttrs (
      attr: _:
      builtins.match ".*-(${systems})(-.*)?" (nameOf attr) == null
      || builtins.match ".*-${platform}(-gnu)?" (nameOf attr) != null
    ) (import ../.bun.nix fetchers);
}
