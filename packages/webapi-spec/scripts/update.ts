/**
 * Downloads the SuperOffice Swagger files and regenerates `data/<kind>/`.
 *
 *   vpx scripts/update.ts                 # download from docs.superoffice.com
 *   vpx scripts/update.ts --zip-dir <dir> # use Swagger-v1-REST.zip / Swagger-v1-Agents.zip from <dir>
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { strFromU8, unzipSync } from "fflate";
import { convertSwagger } from "../src/convert.js";
import { buildMeta, DATA_FILES, findSwaggerEntry, SWAGGER_SOURCES } from "../src/sources.js";
import { asSwaggerDocument } from "../src/swagger.js";
import type { ApiKind, ApiSpecMeta } from "../src/types.js";

const DATA_DIR = join(import.meta.dirname, "..", "data");

async function readZip(kind: ApiKind, zipDir: string | undefined): Promise<Uint8Array> {
  const url = SWAGGER_SOURCES[kind];
  if (zipDir !== undefined) {
    return new Uint8Array(await readFile(join(zipDir, basename(new URL(url).pathname))));
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Downloading ${url} failed: ${response.status} ${response.statusText}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

async function readExistingHash(metaPath: string): Promise<string | undefined> {
  try {
    const meta = JSON.parse(await readFile(metaPath, "utf8")) as Partial<ApiSpecMeta>;
    return meta.sha256;
  } catch {
    return undefined;
  }
}

async function readIfExists(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return undefined;
  }
}

/**
 * Pretty-printed, so an update shows up as a readable diff.
 * @param value - The data to write.
 * @returns The file content.
 */
function jsonFile(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

async function update(kind: ApiKind, zipDir: string | undefined): Promise<void> {
  const files = unzipSync(await readZip(kind, zipDir));
  const entry = findSwaggerEntry(Object.keys(files));
  const text = strFromU8(files[entry] ?? new Uint8Array());
  const converted = convertSwagger(asSwaggerDocument(JSON.parse(text)), kind);
  const sha256 = createHash("sha256").update(text).digest("hex");
  const dir = join(DATA_DIR, kind);
  const outputs: Readonly<Record<string, string>> = {
    [DATA_FILES.catalog]: jsonFile(converted.catalog),
    [DATA_FILES.schemas]: jsonFile(converted.schemas),
  };

  // Skip only when both the source and the generated files are current: a converter change or a
  // missing file must still regenerate the data, even when SuperOffice's Swagger is unchanged.
  const sourceUnchanged = (await readExistingHash(join(dir, DATA_FILES.meta))) === sha256;
  const existing = await Promise.all(
    Object.keys(outputs).map((file) => readIfExists(join(dir, file))),
  );
  const outputUnchanged = Object.values(outputs).every((content, i) => existing[i] === content);
  if (sourceUnchanged && outputUnchanged) {
    console.log(`${kind}: unchanged`);
    return;
  }
  const meta = buildMeta(kind, converted, sha256, new Date());

  await mkdir(dir, { recursive: true });
  for (const [file, content] of Object.entries(outputs)) {
    await writeFile(join(dir, file), content);
  }
  await writeFile(join(dir, DATA_FILES.meta), jsonFile(meta));
  console.log(`${kind}: ${meta.operationCount} operations, ${meta.schemaCount} schemas`);
}

const { values } = parseArgs({ options: { "zip-dir": { type: "string" } } });
for (const kind of Object.keys(SWAGGER_SOURCES) as ApiKind[]) {
  await update(kind, values["zip-dir"]);
}
