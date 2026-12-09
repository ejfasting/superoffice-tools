import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ApiCatalog, ApiKind, ApiOperation, ApiSchemas } from "@ejfasting/webapi-spec";

/** File names in each `<kind>` folder, as written by `@ejfasting/webapi-spec`'s update script. */
const CATALOG_FILE = "catalog.json";
const SCHEMAS_FILE = "schemas.json";

/** An operation with the catalog it belongs to. */
export interface FoundOperation {
  readonly catalog: ApiCatalog;
  readonly operation: ApiOperation;
}

/** Reads the WebAPI definitions that ship with the extension. */
export interface IApiSpecService {
  /**
   * Gives the catalog of endpoints for an API.
   * @param kind - Which API.
   * @returns The catalog.
   */
  catalog(kind: ApiKind): Promise<ApiCatalog>;

  /**
   * Gives the named schemas that request bodies of an API use.
   * @param kind - Which API.
   * @returns The schemas, by name.
   */
  bodySchemas(kind: ApiKind): Promise<ApiSchemas>;

  /**
   * Looks up an endpoint by operation ID.
   * @param kind - Which API.
   * @param id - The operation ID.
   * @returns The endpoint and its catalog, or `undefined` when there is no such endpoint.
   */
  findOperation(kind: ApiKind, id: string): Promise<FoundOperation | undefined>;
}

/**
 * Reads the WebAPI definitions that the build copies from `@ejfasting/webapi-spec` into the extension.
 * Each file is read once, on first use. It does not import `vscode`.
 */
export class ApiSpecService implements IApiSpecService {
  private readonly catalogs = new Map<ApiKind, Promise<ApiCatalog>>();
  private readonly schemas = new Map<ApiKind, Promise<ApiSchemas>>();

  /**
   * @param dataDir - The folder that holds one sub-folder per API kind, for example `dist/webapi-spec`.
   */
  constructor(private readonly dataDir: string) {}

  public catalog(kind: ApiKind): Promise<ApiCatalog> {
    return cached(this.catalogs, kind, () => this.readJson<ApiCatalog>(kind, CATALOG_FILE));
  }

  public bodySchemas(kind: ApiKind): Promise<ApiSchemas> {
    return cached(this.schemas, kind, () => this.readJson<ApiSchemas>(kind, SCHEMAS_FILE));
  }

  public async findOperation(kind: ApiKind, id: string): Promise<FoundOperation | undefined> {
    const catalog = await this.catalog(kind);
    for (const group of catalog.groups) {
      const operation = group.operations.find((candidate) => candidate.id === id);
      if (operation) {
        return { catalog, operation };
      }
    }
    return undefined;
  }

  private async readJson<T>(kind: ApiKind, file: string): Promise<T> {
    // Safe: the files are built by `@ejfasting/webapi-spec` with these types and ship with the extension.
    return JSON.parse(await readFile(join(this.dataDir, kind, file), "utf8")) as T;
  }
}

function cached<T>(
  cache: Map<ApiKind, Promise<T>>,
  kind: ApiKind,
  load: () => Promise<T>,
): Promise<T> {
  const existing = cache.get(kind);
  if (existing) {
    return existing;
  }
  const loading = load();
  cache.set(kind, loading);
  // A failed read is retried on the next call instead of failing forever.
  loading.catch(() => cache.delete(kind));
  return loading;
}
