import type { ConvertedSpec } from "./convert.js";
import type { ApiKind, ApiSpecMeta } from "./types.js";

/** Where SuperOffice publishes each Swagger file, as a zip with one JSON file inside. */
export const SWAGGER_SOURCES: Readonly<Record<ApiKind, string>> = {
  rest: "https://docs.superoffice.com/downloads/api/Swagger-v1-REST.zip",
  agents: "https://docs.superoffice.com/downloads/api/Swagger-v1-Agents.zip",
};

/** File names under `data/<kind>/`. */
export const DATA_FILES = {
  catalog: "catalog.json",
  schemas: "schemas.json",
  meta: "meta.json",
} as const;

/**
 * Picks the Swagger JSON file out of an unzipped archive.
 * @param entries - File names in the archive.
 * @returns The name of the only `.json` file.
 * @throws Error when the archive has no `.json` file, or more than one.
 */
export function findSwaggerEntry(entries: readonly string[]): string {
  const json = entries.filter((name) => name.toLowerCase().endsWith(".json"));
  const [only] = json;
  if (only === undefined || json.length > 1) {
    throw new Error(`Expected one .json file in the archive, found ${json.length}.`);
  }
  return only;
}

/**
 * Describes a download, for `meta.json`.
 * @param kind - Which API the file describes.
 * @param converted - The converted spec.
 * @param sha256 - Hash of the Swagger JSON.
 * @param downloadedAt - When the file was downloaded.
 * @returns The metadata.
 */
export function buildMeta(
  kind: ApiKind,
  converted: ConvertedSpec,
  sha256: string,
  downloadedAt: Date,
): ApiSpecMeta {
  return {
    kind,
    sourceUrl: SWAGGER_SOURCES[kind],
    downloadedAt: downloadedAt.toISOString(),
    sha256,
    operationCount: converted.catalog.groups.reduce(
      (count, group) => count + group.operations.length,
      0,
    ),
    schemaCount: Object.keys(converted.schemas).length,
  };
}
