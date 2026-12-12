# superoffice-tools

Monorepo for SuperOffice developer tooling, currently centered on the VS Code extension in `packages/vscode-extension`.

For extension usage and feature documentation, see `packages/vscode-extension/README.md`.

## Toolchain

This repository uses **Vite+** as the unified toolchain.

- Primary CLI: `vp`
- Linting/formatting/checks: `vp check`
- Build/pack workflows: `vp pack`
- Testing: `vp test`

Vite+ wraps and coordinates tools such as tsdown, Oxlint, and Oxfmt.

## Prerequisites

- Vite+ CLI (`vp`). See https://viteplus.dev/guide/ for installation.
- Node.js and pnpm are provisioned by Vite+ (the pnpm version is pinned via `packageManager` in `package.json`).

## Getting started

Run from repository root:

```bash
vp install                 # install dependencies (also sets up git hooks via `prepare`)
vp run langium:generate    # generate the Langium parser into packages/langium-crmscript/src/generated (gitignored)
vp check                   # format, lint and type check
vp test                    # run tests
```

The generate step is required on a fresh clone: `vp check`, `vp test` and the extension build all import the generated Langium code.

## Common commands

Run from repository root unless noted.

```bash
vp check
vp test
```

Root scripts (run with `vp run <script>`):

| Script                           | What it does                                                                       |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| `langium:generate`               | Generate Langium parser code for `crmscript-language`                              |
| `langium:bundle`                 | Generate and build `crmscript-language`                                            |
| `webapi-spec:update`             | Download the SuperOffice Swagger files and regenerate `packages/webapi-spec/data`  |
| `crmscript-builtins:update`      | Download the CRMScript reference and regenerate `packages/crmscript-builtins/data` |
| `vscode:bundle`                  | Production (minified) build of the extension                                       |
| `vscode:package`                 | Package the extension as a `.vsix` (runs `webapi-spec:update` first)               |
| `vscode:publish[:minor\|:patch]` | Publish the extension to the Marketplace (runs `webapi-spec:update` first)         |

To run a script in a single package from the root, use a filter, e.g. `vp run -F ./packages/vscode-extension watch`.

## Develop the VS Code extension

1. Complete [Getting started](#getting-started).
2. Press `F5` (launch configuration `vscode-extension`). This starts the `watch` task (`vp pack --watch --sourcemap` in `packages/vscode-extension`) and opens `test-workspace/` in an Extension Development Host.

Extension entry point: `packages/vscode-extension/src/extension.ts`.

## Repository structure

```text
.
|- package.json
|- pnpm-workspace.yaml
|- vite.config.ts
|- packages/
|  |- vscode-extension/     # VS Code extension (package name: superoffice-tools)
|  |- langium-crmscript/    # CRMScript language server, Langium grammar (package name: crmscript-language)
|  |- script-core/          # Shared CRMScript includes (package name: @ejfasting/script-core)
|  |- webapi-spec/          # SuperOffice WebAPI definitions for the API tester (package name: @ejfasting/webapi-spec)
|  |- crmscript-builtins/   # CRMScript built-in classes generated from SuperOffice's docs (package name: @ejfasting/crmscript-builtins)
|- test-workspace/          # Local workspace for manual extension testing
|- index.html               # OAuth callback page (served via GitHub Pages)
```

## CI

CI runs the Vite+ workflow:

```bash
vp install
vp run langium:bundle
vp check
vp test
vp run vscode:bundle
```

## Releasing

CI publishes the extension to the Marketplace when `packages/vscode-extension/package.json` on `main` has a version that is not on the Marketplace yet. To release, open one PR that:

1. Bumps `version` in `packages/vscode-extension/package.json`.
2. In `packages/vscode-extension/CHANGELOG.md`, renames `## [Unreleased]` to `## [<version>] - <YYYY-MM-DD>` and adds a new, empty `## [Unreleased]` above it.

Merging the PR publishes the release.

## Contributing

- Keep changes focused and scoped: one task per PR.
- Before opening a PR, run `vp check`, `vp test` and `vp run vscode:bundle` (the production build; it does not publish).
- Fill in the PR template. The rules for code and for agents are in [AGENTS.md](AGENTS.md).

## License

ISC (see package manifests for details).
