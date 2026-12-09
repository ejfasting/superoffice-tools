<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

# Project instructions

Setup, scripts, repository layout and CI are documented in [README.md](README.md); read it before building or testing. Extension features are documented in [packages/vscode-extension/README.md](packages/vscode-extension/README.md).

## Packages

- `packages/vscode-extension` (`superoffice-tools`): the VS Code extension. Entry point is `src/extension.ts`. The other folders under `src/` are `contributes/` (VS Code contribution points), `providers/` (tree view, auth, virtual file system), `services/` (HTTP, authentication, file system, scripts), `handlers/` (used by services) and `language/` (CRMScript language server entry point).
- `packages/langium-crmscript` (`crmscript-language`): the CRMScript Langium grammar (`src/*.langium`), the validator and the type system.
- `packages/script-core` (`@ejfasting/script-core`): shared CRMScript include handling.
- `packages/webapi-spec` (`@ejfasting/webapi-spec`): the SuperOffice WebAPI Swagger definitions in compact form for the WebAPI tester, with the converter and update script. See its README.

## Generated files: do not edit by hand

- `packages/langium-crmscript/src/generated/` and `packages/langium-crmscript/syntaxes/*.tmLanguage.json`: change the `.langium` grammar instead, then run `vp run langium:generate`.
- `packages/webapi-spec/data/`: run `vp run webapi-spec:update` instead (it downloads the Swagger files from docs.superoffice.com).
- `dist/` in any package: build output.

## Branches

- Before starting work on a new branch, including one in a new worktree, update `main` from GitHub and branch from it: `git checkout main && git pull --ff-only` (in a worktree: `git fetch origin` and branch from `origin/main`). Then run `vp install`. Merged pull requests must be in the new branch.

## Code conventions

- TypeScript in strict mode. Do not use `any`. Give exported functions explicit return types.
- Use `interface` for object shapes. Use `type` for what an interface cannot express: unions (including a one-member union that is meant to grow, such as a set of messages), intersections, literal types and types derived from other types. Prefer `const` and `readonly`.
- Webview messages live in `packages/vscode-extension/src/shared/messages.ts`. Name each message as an interface with a JSDoc comment saying who sends it and when, and build each direction's union from those names.
- Keep modules small with one responsibility. Return early instead of nesting conditionals. Keep side effects out of utility functions.
- Exported functions need JSDoc comments with a description, `@param` for each parameter and `@returns`.
- Before referencing a dependency, check that it is declared in the package's `package.json`. Versions live in the catalog in `pnpm-workspace.yaml`.
- Tests are in `packages/*/test/**/*.test.ts`. Put logic in plain functions so it can be unit tested.
