{
  inputs = {
    nixpkgs.url = "github:nixos/nixpkgs?ref=nixos-unstable";
    flake-parts.url = "github:hercules-ci/flake-parts";
    treefmt-nix = {
      url = "github:numtide/treefmt-nix";
      inputs.nixpkgs.follows = "nixpkgs";
    };
  };

  outputs = inputs:
    inputs.flake-parts.lib.mkFlake {inherit inputs;} ({lib, ...}: {
      systems = lib.systems.flakeExposed;
      imports = [
        inputs.treefmt-nix.flakeModule
      ];
      perSystem = {
        self',
        pkgs,
        ...
      }: {
        treefmt = {
          settings.excludes = [
            "worker-configuration.d.ts"
          ];
          programs.deadnix = {
            enable = true;
            priority = 1;
          };
          programs.alejandra = {
            enable = true;
            priority = 2;
          };
          settings.formatter.bun = {
            command = "${pkgs.bun}/bin/bun";
            options = ["fmt" "--"];
            includes = [
              "*.ts"
              "*.yaml"
              "*.json"
              "*.toml"
            ];
          };
        };

        packages.fdroidserver = pkgs.fdroidserver.overrideAttrs (old: {
          patches =
            (old.patches or [])
            ++ [
              ./fdroidserver.patch
            ];
        });

        devShells.default = pkgs.mkShell {
          packages = builtins.attrValues {
            inherit
              (self'.packages)
              fdroidserver
              ;
            inherit
              (pkgs)
              jdk
              bun
              nodejs
              just
              apkeditor
              wrangler
              ;
          };
        };
      };
    });
}
