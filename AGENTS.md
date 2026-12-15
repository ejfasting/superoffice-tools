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

The rules below exist so a human can still read the code after many agent changes. When a rule and existing code disagree, the rule wins in the files the task already changes: fix the code there, or say in the PR that it is left as is. Do not open other files only to fix them; that is a task of its own.

`vp check` enforces the rules marked _(lint)_ through the `lint` block in the root `vite.config.ts`. When you change one of those rules here, change the lint config in the same PR. Do not silence a lint rule in code; if an exception is really needed, add it as an override in `vite.config.ts` with a comment that says why.

## Working with the maintainer

- Answer questions and reviews without editing files.
- Before a code or design change, propose the plan and wait for a yes.
- One PR holds one agreed task. Problems found along the way become follow-ups (a list in the PR, or an issue), not extra changes.
- Ask before committing, pushing, opening a PR or commenting on GitHub.

## Definition of done

A change is ready for review when:

- `vp check` passes with no new warnings, and `vp test` passes.
- `vp run vscode:bundle` builds. It runs the production build that publishing uses (`vp pack --minify` in `packages/vscode-extension`), the only step that catches bundling problems; it does not publish anything.
- The change has been checked in VS Code (see below) before the PR is opened.
- The PR fills in `.github/pull_request_template.md`, including the manual checks in VS Code that are still needed.
- A PR that changes what users see or do adds its entry to `packages/vscode-extension/CHANGELOG.md` (see below).

### Manual checks in VS Code

The maintainer's machine can run the extension in VS Code Insiders, beside the maintainer's own VS Code, with a real SuperOffice sign-in, and an agent can drive that window from the shell. [`.claude/skills/check-in-vscode/SKILL.md`](.claude/skills/check-in-vscode/SKILL.md) says how, and what needs the maintainer's yes. Run it before you open a PR, for every change to code that the extension or the language server runs; a change to docs, tests or CI only needs none. Run the checks again before you push a change to code that was checked. Tick only the checks you ran, and list any you could not run, with the reason, for the maintainer.

### Changelog

`packages/vscode-extension/CHANGELOG.md` follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The Marketplace shows it in the extension's Changelog tab.

- A PR that changes what users see or do adds one line under `## [Unreleased]`, in `Added`, `Changed`, `Fixed` or `Removed`.
- The line is written for users, not developers: what they can now do, or what no longer goes wrong. No file or function names.
- Refactors, tests, CI, dependencies without visible effect, and agent or docs-only changes add no entry. The PR says "No changelog entry: internal change."
- A security fix gets an entry under `Fixed`.
- The CRMScript language support (`packages/langium-crmscript`, `packages/crmscript-builtins` and the language server) is not in use yet. Its changes add no entry, even when they change what the editor shows, until the maintainer declares it ready for testing. The PR says "No changelog entry: CRMScript language support is not in use yet."
- The release PR, not the feature PR, renames `## [Unreleased]` to the version and date (see "Releasing" in [README.md](README.md)).

Commit messages are one imperative sentence that says what changed ("Fix sign-in when two run at once"), without a prefix. GitHub adds the PR number when the PR is squash-merged.

## Packages

- `packages/vscode-extension` (`superoffice-tools`): the VS Code extension. Entry point is `src/extension.ts`.
- `packages/langium-crmscript` (`crmscript-language`): the CRMScript Langium grammar (`src/*.langium`), the validator and the type system.
- `packages/script-core` (`@ejfasting/script-core`): shared CRMScript include handling.
- `packages/webapi-spec` (`@ejfasting/webapi-spec`): the SuperOffice WebAPI Swagger definitions in compact form for the WebAPI tester, with the converter and update script. See its README.
- `packages/crmscript-builtins` (`@ejfasting/crmscript-builtins`): the CRMScript built-in classes, enums and global functions as definition text, generated from SuperOffice's CRMScript reference, with the converter and update script. See its README.

## Generated files: do not edit by hand

- `packages/langium-crmscript/src/generated/` and `packages/vscode-extension/syntaxes/*.tmLanguage.json`: change the `.langium` grammar instead, then run `vp run langium:generate`.
- `packages/webapi-spec/data/`: run `vp run webapi-spec:update` instead (it downloads the Swagger files from docs.superoffice.com).
- `packages/crmscript-builtins/data/`: run `vp run crmscript-builtins:update` instead (it downloads the CRMScript reference from the SuperOfficeDocs repository on GitHub).
- `dist/` in any package: build output.

## Branches

- Before starting work on a new branch, including one in a new worktree, update `main` from GitHub and branch from it: `git checkout main && git pull --ff-only` (in a worktree: `git fetch origin` and branch from `origin/main`). Then run `vp install`. Merged pull requests must be in the new branch.

## Scope

- Do not add a new pattern, library, folder or abstraction when an existing one does the job. If one is really needed, say so in the PR and update this file in the same PR.
- Do not change files outside the task, unless the PR names the refactor.
- Mention every new runtime dependency and every new generated or committed data file in the PR, with its size.

## Language package (`langium-crmscript`)

- Follow the [Langium documentation](https://langium.org/docs/) for each concern: the grammar for syntax, scope computation and the scope provider for which names are visible, the linker for choosing among candidates, validation checks for errors, and the LSP services for editor features. Do not reach the same result through another service's internals.
- Before writing code for a language rule, name in the plan the Langium service that owns it, the documentation page, and the public API you will use. Look the API up in the installed version's type definitions (`node_modules/langium/lib/**/*.d.ts`), since the documentation is not versioned, and use an existing method (such as `Scope.getElements` or `Linker.getCandidates`) before writing a helper.
- When the documentation does not cover a case, say so in the plan, name the closest Langium example or recipe (Lox, domainmodel, the scoping recipes), and ask before choosing an approach.
- Use only Langium's public API: what `langium` exports. No fields that start with `_`, no casts to reach protected or private members, no changes to Langium's objects after it creates them. If the public API cannot do it, stop and ask.
- Do not extend code that bypasses a Langium service. If the task needs it to change, stop, say so, and propose fixing it first in its own PR that names the Langium page it follows.
- A rule is enforced in one place. If a change needs the same rule in a second place, stop: one of the two bypasses a Langium service.
- Which names are visible, and the candidates for a reference, come only from scope computation and the scope provider. Do not collect declarations by walking the syntax tree (siblings, containers) anywhere else.
- Validation checks read references the linker resolved (`ref`). They never look names up themselves.
- When an override has to repeat a Langium default because the default has no hook for the change, say so in a comment that names the default method.
- Cache with Langium's `DocumentCache` or `WorkspaceCache`, not a `Map` or a module-level `WeakMap`.
- The grammar decides the shape of the syntax tree. When code would have to re-sort, regroup or rebuild structure from the tree, change the grammar instead, and use Langium's grammar features (declared types, `infix` rules) before working around them in code.
- Text positions (`$cstNode` offsets and ranges) are for editor features such as diagnostics and hover, never for what the language means. Order comes from the tree: code from an `#include` shares the position of its directive.
- Change the grammar in `src/*.langium`, then run `vp run langium:generate`. Never edit the generated files.
- Services are registered through Langium's dependency injection in `crmscript-module.ts`: declare them in `CrmscriptAddedServices` (or override a Langium default in the module) and create them there. Other code receives them through the services object, never with `new`.
- Validation checks are methods on `CrmscriptValidator`, registered in `registerValidationChecks`. Their messages follow the rules for user-facing text: a full sentence that ends with a period.
- `src/type-system/` holds pure functions over the syntax tree: no services, no I/O. Test them directly.
- File names in this package are kebab-case (`crmscript-validator.ts`).

## Where code goes (extension)

Each folder under `packages/vscode-extension/src/` has one job:

| Folder         | Holds                                                                                                                                                                                                                                                                      |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `extension.ts` | `activate`: creates every service and provider and passes them their dependencies.                                                                                                                                                                                         |
| `contributes/` | Registration with VS Code: commands, views, change tracking, authentication, language client. One file per contribution point, named after it (`commands.ts`); a feature's command handlers may live in their own file (`changeCommands.ts`), registered in `commands.ts`. |
| `providers/`   | Classes that implement a VS Code provider interface, and the webview views and panels.                                                                                                                                                                                     |
| `services/`    | I/O (HTTP, files, secrets) and state. Services throw; they do not show messages.                                                                                                                                                                                           |
| `shared/`      | Pure logic and types: no `vscode` import, no I/O. Used by the host and the webviews, and where most unit tests point.                                                                                                                                                      |
| `webview/`     | The React app. `host/` talks to the extension, `components/` holds reusable parts, one folder per view.                                                                                                                                                                    |
| `language/`    | The CRMScript language server entry point.                                                                                                                                                                                                                                 |

- No other top-level folders, and no catch-all files such as `utils.ts` or `helpers.ts`. Name a file after what it does.
- If a function does not need `vscode` or I/O, it goes in `shared/`, even if only the host uses it. Nothing in `shared/` imports `vscode` _(lint)_.
- `shared/` has one folder per feature and per topic that several features use. Put a file in the folder it belongs to; only helpers used across features (`errors.ts`, `unknownValue.ts`, `logger.ts`) sit directly in `shared/`. A new folder needs the same justification as any other (see Scope).

  | `shared/` folder   | Holds                                                                               |
  | ------------------ | ----------------------------------------------------------------------------------- |
  | `auth/`            | Sign-in and sessions: token and session types, their parsers, expiry.               |
  | `superoffice/`     | SuperOffice data formats: archive rows, paging, encoded values, field types.        |
  | `explorer/`        | The explorer sidebar's data, the script folder tree, the Changes tab and upload.    |
  | `webapiTester/`    | The WebAPI tester: endpoint list, request building, response display.               |
  | `scriptDetails/`   | A script's details tab: the form's values, validation and the changes a save sends. |
  | `webviewProtocol/` | How the host and the webviews talk: messages and the webview HTML page.             |
  | `keyboard/`        | Key handling for widgets, following the WAI-ARIA patterns.                          |

- Two files must not share a name across folders.

## Services and dependencies

- Services follow the Dependency Injection pattern. A service never creates or imports the services it uses: it receives them through its constructor, typed as their interfaces. `extension.ts`, or a `register…` function it calls, creates every service and wires them together.
- No mutable module state: do not export `let`, and do not import a service instance from another module.
- Every service in `services/` is an interface plus a class, in the same file: `IHttpService` and `class HttpService implements IHttpService`. The interface lists the public members that callers use.
- Callers depend on the interface: constructor parameters, function parameters and dependency objects such as `CommandDependencies` use `IHttpService`, never `HttpService`. Only `extension.ts` (and the `register…` function that creates a service) names the class.
- Only one `@superoffice/webapi` `WebApi` client exists, inside `HttpService`: the library keeps the token in static options that every new client replaces.
- `dispose()` is not part of the interface; the class implements `Disposable` separately, and whoever creates it disposes it.
- Tests fake a service by implementing its interface.
- Only `TextFileService` calls `workspace.fs` _(lint)_. It reads and writes text files at any path and knows nothing about SuperOffice. It refuses a path inside the workspace folder that goes through a symbolic link, since a cloned repository can bring links that point outside it. Services that know which files to use (`FileSystemService` for the `.suo` file and downloaded scripts, `ScriptOriginalStore` for `.superoffice/index.json` and `objects/`) go through `ITextFileService`.
- An interface for something that is not a service, such as `SessionGuard` (what the HTTP layer needs from the authentication provider), is named for its role, without `I`.

## Talking to SuperOffice

- SuperOffice API calls go through `@superoffice/webapi`, in `HttpService`.
- When the library has no client for an endpoint (today: `PATCH /api/v1/CRMScript/{id}`), write a small class in `httpService.ts` that extends its `WebApiBase`, like the library's own REST clients. Make it together with the `WebApi` client, after `authenticateWithToken`, since it copies the token from the library's shared options. Replace it once the library has one.
- Uploading a script's source goes through `ScriptUploadService`, never a direct PATCH. It refuses a script whose `index.json` entry has no `scriptId` and `tenant` (downloaded before upload existed) or whose tenant is not the signed-in one, and it compares the server's source with the stored version first, so a script changed in SuperOffice is never overwritten without the user's Force Upload. The script type comes from the file extension (`.crmscript` sends `source`, `.tsfso` sends `sourceCode`).
- For TypeScript, a PATCH's success is `validationResult.valid` in the response, not the HTTP status. An invalid script is not stored as the new downloaded version.
- Raw `fetch` is only for the WebAPI tester (`ApiRequestService`) and the OAuth token exchange (`AuthenticationService`).
- Every call that sends the access token goes through `runWithSession`, so an expired or rejected session signs the user out once.
- The host checks every webview message again before acting on it (for example, `requestPanels` runs `buildRequest` again). Webviews never receive tokens.
- Do not loosen the webview Content Security Policy in `shared/webviewProtocol/webviewHtml.ts`: our own files through `cspSource`, and scripts only through the per-page nonce. No `unsafe-inline`, no `unsafe-eval`, no remote hosts. Webviews get data only through messages.

## Errors and messages

- Services throw. Only commands (`contributes/`) and providers show messages to the user.
- Turn a caught value into text with `errorMessage()` from `shared/errors.ts`, or `errorSentence()` when the text is shown to the user (it adds the final period that library messages often lack).
- Declare a custom `Error` class next to the code that throws it, and set its `name`.
- User-facing text is a full sentence that ends with a period. It says what failed and, when the user can do something, what to do: "Script not found. Refresh the explorer and try again."
- When that action is one of our commands, the notification also gets a button that runs it, through `showErrorWithAction` in `contributes/commands.ts` (for example **Refresh** or **Sign in**).
- Do not swallow errors. A deliberate ignore gets a comment that says why.
- No `console.log` or `console.error` in extension host code _(lint)_. Log through the one "SuperOffice" `LogOutputChannel` created in `extension.ts`; classes receive it through their constructor as `Logger` (`shared/logger.ts`), which tests fake. The language server may write to stderr.
- Log a failure that is ignored on purpose or replaced by a default, as a warning, so it is not silent. Errors shown to the user are not logged again. Never log tokens, sessions or response bodies.

## Types and untrusted data

- TypeScript in strict mode. Do not use `any` _(lint)_. Give exported functions explicit return types _(lint)_.
- Use `interface` for object shapes _(lint)_. Use `type` for what an interface cannot express: unions (including a one-member union that is meant to grow, such as a set of messages), intersections, literal types and types derived from other types. Prefer `const` and `readonly`.
- Do not use `as` on data from outside the code: `JSON.parse`, HTTP responses, secret storage, `getState`, command arguments, `data-*` attributes. Check it with a guard function (`parseToken`, `asSwaggerDocument`); put the guard in `shared/` unless it needs `vscode`. Any other `as` needs a comment that says why it is safe.
- Data that our own scripts generate and that ships inside the extension (the WebAPI spec files from `@ejfasting/webapi-spec`) is not outside data: it may be read with `as` and a comment that names the script that writes it.
- Put a type in the module that owns it, or in `shared/` when several modules use it. No `.types.ts` files.
- Webview messages live in `packages/vscode-extension/src/shared/webviewProtocol/messages.ts`. Name each message as an interface with a comment saying who sends it and when, and build each direction's union from those names.

## Commands

- Every member of the `Commands` enum in `contributes/commands.ts` has an entry in `contributes.commands` in the extension's `package.json`, and every entry there has a member in the enum. Change both in the same PR.

## Imports

- Import named members: `import { window } from "vscode"`, `import { join } from "node:path"`. No `import * as` _(lint)_.
- No default exports _(lint)_, except `vite.config.ts`, which Vite loads through one.
- The ESM packages (`webapi-spec`, `crmscript-builtins`, `script-core`, `langium-crmscript`) use `.js` extensions on relative imports. The extension is bundled as CommonJS and uses none.
- Before referencing a dependency, check that it is declared in the package's `package.json`. Versions live in the catalog in `pnpm-workspace.yaml`. One exception: `@types/vscode` is pinned to an exact version in the extension's `package.json`, because `vsce` reads that version literally and cannot parse `catalog:`. Keep it equal to the lowest version `engines.vscode` allows, and change both together.

## Webviews

- A view talks to the host only through `useHost`.
- UI state that must survive hiding goes through `usePersistedState`, as JSON values only (arrays, not sets), with a guard for the saved value (from `shared/unknownValue.ts` or next to the type).
- Reuse `components/` (`Tabs`, `DataTable`, `PageHeader`, `Status`, `LoadStateView`) before writing new markup.
- Interactive widgets follow the WAI-ARIA patterns. Put their key handling in `shared/keyboard/`, with tests.
- Each view folder has its own `.css` file; shared styles go in `webview/styles.css`. Style only with `--vscode-*` theme variables.

## Comments

- Default to no comments. Names, types and structure show what the code does.
- Comment only what the code cannot show: non-obvious business rules, hidden constraints, magic values, side effects and errors a caller must handle, and why a choice that looks wrong is deliberate. One or two sentences.
- Do not restate the signature: no `@param` or `@returns` that only repeat a name or a type.
- When a service member needs a comment, put it on the interface. The class does not repeat it.
- Never narrate changes or history ("previously X", "refactored from…", "fixed the bug where…") and never refer to plans, sessions or conversations. That belongs in the commit message or the PR description.
- A comment that no longer matches the code is a bug: fix or delete it in the change that made it wrong.

## Code shape

- Keep modules small with one responsibility: at most 300 lines per file and 50 lines per function _(lint, warning)_. Test files and the generated CRMScript built-in definitions in `crmscript-builtins/data/` are exempt.
- Existing code over the limits shows as warnings in `vp check`. Do not add new warnings: split a function you are changing when it goes over the limit, and leave other oversized code for its own task.
- Return early instead of nesting conditionals. Keep side effects out of `shared/`.

## Tests

- Tests are in `packages/*/test/**/*.test.ts`. Put logic in plain functions so it can be unit tested.
- Name each test file after the module it tests (`shared/superoffice/paging.ts` → `test/paging.test.ts`). `test/` stays flat; it does not mirror the folders in `src/`, one module per file.
- Shared fakes and builders go in `test/helpers/`. Do not copy a helper into a second test file.
- Test behaviour, not constants or one-line wrappers. One test per behaviour.
- Existing tests describe the intended behaviour. A cleanup or refactor must pass them unchanged. Do not change an expectation, delete or skip a test, loosen an assertion or rewrite how a test reaches its node without the maintainer's yes. If a test seems to need a change, list each one and why in the plan, and wait.
- New behaviour gets new tests. Do not edit an existing test to fit new behaviour unless the plan names it and the maintainer agreed.
