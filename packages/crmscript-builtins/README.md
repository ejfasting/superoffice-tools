# @ejfasting/crmscript-builtins

The CRMScript built-in classes, enums and global functions as definition text, for the CRMScript language server. The package downloads SuperOffice's CRMScript reference, converts it, and keeps the result in `data/`, so the definitions can be updated without touching the language package.

## Data

`data/` is generated and committed. Do not edit it by hand.

| File                             | Contents                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `CRMScript.<Namespace>/<X>.ts`   | One class as definition text. `CRMScript.Global/Void.ts` also holds the global functions.   |
| `CRMScript.<Namespace>/Enums.ts` | The namespace's enums.                                                                      |
| `CRMScript<Namespace>.ts`        | Joins a namespace's files.                                                                  |
| `unresolved.ts`                  | An empty class for each type the reference refers to but does not describe.                 |
| `builtins.ts`                    | `builtins`: the whole library as one definition text.                                       |
| `meta.json`                      | `BuiltinsMeta`: source commit, generation time, counts, unresolved types and skipped files. |

Source: the DocFX `ManagedReference` YAML files in [SuperOfficeDocs/docs `api-sources/crmscript`](https://github.com/SuperOfficeDocs/docs/tree/main/api-sources/crmscript).

## Updating

```bash
vp run crmscript-builtins:update                 # from the repository root
vpx scripts/update.ts --force                    # from this folder: regenerate even if the source has no new commit
vpx scripts/update.ts --yaml-dir <dir>           # from this folder: use .yml files already downloaded to <dir>
```

The update asks GitHub for the last commit that changed the source folder. If `meta.json` already records it, nothing happens; after a change to the converter, run with `--force`. Otherwise it downloads every `.yml` file at that commit, converts them and rewrites `data/`. Set `GITHUB_TOKEN` if the GitHub API rate limit gets in the way.

The update prints a warning for every place where the reference contradicts itself or leaves something out, and for each choice it made there.

## How the reference is read

- Namespace index files and the `DataStructure` namespace (Array, Struct) are skipped: the grammar handles arrays and structs itself.
- The methods of `Global.Void` are the global functions.
- The reference states a member's parameters three times: in the uid (`HTTP.addHeader(String,String)`), in the parameter list and in the signature text. Each is wrong somewhere, so the list that another one agrees with wins; when all three disagree, the signature text wins. Parameter names come from the signature text when it has them.
- The return type comes from the signature text, or from the uid when the signature's is not a known class. When the two differ only in `[]`, the array wins.
- A type that refers to an enum is written as `Integer`: enums are not classes in the definition grammar, and CRMScript passes their values as integers.
- Enums get the prefix `NS` (`ActivityStatus` becomes `NSActivityStatus`). A member's value is read from the start of its summary (`"1: Started"`); most members have none and get `0`.
- Doc comments are the summaries. Examples, remarks and versions are left out.

## Code

- [src/docfx-yaml.ts](src/docfx-yaml.ts): the parts of a DocFX file the converter reads, and `asDocfxFile`, which checks parsed YAML.
- [src/signature.ts](src/signature.ts) and [src/type-names.ts](src/type-names.ts): read signature text and type names.
- [src/member-convert.ts](src/member-convert.ts): methods and constructors.
- [src/library-convert.ts](src/library-convert.ts): `convertLibrary`, from all files to classes, enums and global functions.
- [src/definition-render.ts](src/definition-render.ts): definition text and the files under `data/`.
- [src/builtin-sources.ts](src/builtin-sources.ts): source URLs, GitHub response guards and `buildMeta`.
- [scripts/update.ts](scripts/update.ts): the update script (network and file system).

All but the script are pure functions, unit tested in `test/`.
