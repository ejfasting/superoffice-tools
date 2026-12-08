# @ejfasting/webapi-spec

The SuperOffice WebAPI endpoint definitions in a compact form, for the WebAPI tester in the VS Code extension. The package downloads SuperOffice's Swagger 2.0 files, converts them, and keeps the result in `data/`, so the definitions can be updated without touching the extension.

## Data

`data/<kind>/` holds one folder per Swagger file. `kind` is `rest` or `agents`.

| File           | Contents                                                                                                                                                                                                 |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `catalog.json` | An `ApiCatalog`: endpoints grouped by Swagger tag, with method, path, summary, description, parameters and body schema. Optional headers that every endpoint repeats are stored once as `commonHeaders`. |
| `schemas.json` | `ApiSchemas`: only the named schemas that request bodies use, directly or through other schemas.                                                                                                         |
| `meta.json`    | `ApiSpecMeta`: source URL, download time, SHA-256 of the Swagger JSON, and counts.                                                                                                                       |

The data is committed and pretty-printed, so a change in SuperOffice's API shows up as a readable diff. It is generated: do not edit it by hand.

Sources:

- REST: https://docs.superoffice.com/downloads/api/Swagger-v1-REST.zip
- Agents: https://docs.superoffice.com/downloads/api/Swagger-v1-Agents.zip

## Updating

```bash
vp run webapi-spec:update                                     # from the repository root
vpx scripts/update.ts --zip-dir <dir>                         # from this folder, using zips already downloaded to <dir>
```

The update downloads both zips, converts them and rewrites `data/<kind>/`. A file whose SHA-256 matches `meta.json` is left alone, so an update without API changes leaves no diff. The extension's `vscode:prepublish` script runs the update, so packaging or publishing the extension always includes the latest definitions.

## Code

- [src/types.ts](src/types.ts): the data types (`ApiCatalog`, `ApiOperation`, `ApiParameter`, `ApiSchema`, `ApiSpecMeta`).
- [src/swagger.ts](src/swagger.ts): the parts of a Swagger 2.0 document the converter reads, and `asSwaggerDocument`, which checks parsed JSON.
- [src/convert.ts](src/convert.ts): `convertSwagger` and its helpers. Pure functions, unit tested in `test/`.
- [src/sources.ts](src/sources.ts): download URLs, data file names, `findSwaggerEntry` and `buildMeta`.
- [scripts/update.ts](scripts/update.ts): the update script (network and file system).

The extension imports types from the package root and copies `data/rest/*.json` into its `dist/` at build time (see its `vite.config.ts`), reading the files at runtime.
