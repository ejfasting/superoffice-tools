/**
 * Downloads SuperOffice's CRMScript reference and regenerates `data/`.
 *
 *   vpx scripts/update.ts                  # download from GitHub; skip if the source is unchanged
 *   vpx scripts/update.ts --force          # regenerate even if the source is unchanged
 *   vpx scripts/update.ts --yaml-dir <dir> # use .yml files already downloaded to <dir>
 */
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parse } from "yaml";
import {
  buildMeta,
  commitOfMeta,
  folderListingUrl,
  isSourceFile,
  LATEST_COMMIT_URL,
  latestCommitSha,
  listedFileNames,
  rawFileUrl,
} from "../src/builtin-sources.js";
import { renderModules } from "../src/definition-render.js";
import { asDocfxFile } from "../src/docfx-yaml.js";
import { convertLibrary, type SourceFile } from "../src/library-convert.js";

const DATA_DIR = join(import.meta.dirname, "..", "data");
const META_PATH = join(DATA_DIR, "meta.json");
const DOWNLOADS_AT_ONCE = 16;

async function fetchText(url: string, headers: Record<string, string> = {}): Promise<string> {
  const response = await fetch(url, {
    headers: { "User-Agent": "crmscript-builtins-update", ...headers },
  });
  if (!response.ok) {
    throw new Error(`Downloading ${url} failed: ${response.status} ${response.statusText}`);
  }
  return response.text();
}

function githubApiHeaders(): Record<string, string> {
  const token = process.env.GITHUB_TOKEN;
  const headers: Record<string, string> = { Accept: "application/vnd.github+json" };
  return token ? { ...headers, Authorization: `Bearer ${token}` } : headers;
}

async function recordedCommit(): Promise<string | undefined> {
  try {
    return commitOfMeta(JSON.parse(await readFile(META_PATH, "utf8")));
  } catch {
    // No meta.json yet, or an unreadable one: treat the data as out of date.
    return undefined;
  }
}

async function downloadAll(commit: string): Promise<Map<string, string>> {
  const listing: unknown = JSON.parse(
    await fetchText(folderListingUrl(commit), githubApiHeaders()),
  );
  const names = listedFileNames(listing).filter(isSourceFile);
  const texts = new Map<string, string>();
  for (let start = 0; start < names.length; start += DOWNLOADS_AT_ONCE) {
    const batch = names.slice(start, start + DOWNLOADS_AT_ONCE);
    const results = await Promise.all(batch.map((name) => fetchText(rawFileUrl(commit, name))));
    batch.forEach((name, index) => texts.set(name, results[index] ?? ""));
  }
  return texts;
}

async function readLocal(dir: string): Promise<Map<string, string>> {
  const names = (await readdir(dir)).filter(isSourceFile);
  const texts = await Promise.all(names.map((name) => readFile(join(dir, name), "utf8")));
  return new Map(names.map((name, index) => [name, texts[index] ?? ""]));
}

function toSources(texts: ReadonlyMap<string, string>): SourceFile[] {
  return [...texts].map(([name, text]) => {
    try {
      return { name, file: asDocfxFile(parse(text)) };
    } catch (error) {
      if (error instanceof Error) {
        error.message = `${name}: ${error.message}`;
      }
      throw error;
    }
  });
}

async function writeData(modules: ReadonlyMap<string, string>, meta: unknown): Promise<void> {
  const targets = [...modules].map(([path, content]) => ({
    target: resolve(DATA_DIR, path),
    content,
  }));
  const outside = targets.find(({ target }) => relative(DATA_DIR, target).startsWith(".."));
  if (outside) {
    throw new Error(`Refusing to write ${outside.target}: it is outside ${DATA_DIR}.`);
  }
  // Start from an empty folder so classes removed from the documentation disappear.
  await rm(DATA_DIR, { recursive: true, force: true });
  for (const { target, content } of targets) {
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  await writeFile(META_PATH, `${JSON.stringify(meta, null, 2)}\n`);
}

async function sourceTexts(
  yamlDir: string | undefined,
  force: boolean,
): Promise<{ commit: string; texts: Map<string, string> } | undefined> {
  if (yamlDir !== undefined) {
    return { commit: "local", texts: await readLocal(yamlDir) };
  }
  const commit = latestCommitSha(
    JSON.parse(await fetchText(LATEST_COMMIT_URL, githubApiHeaders())),
  );
  if (!force && (await recordedCommit()) === commit) {
    return undefined;
  }
  return { commit, texts: await downloadAll(commit) };
}

const { values } = parseArgs({
  options: { "yaml-dir": { type: "string" }, force: { type: "boolean", default: false } },
});
const source = await sourceTexts(values["yaml-dir"], values.force);
if (source === undefined) {
  console.log("Unchanged: the documentation has no new commit. Use --force to regenerate anyway.");
} else {
  const library = convertLibrary(toSources(source.texts));
  const meta = buildMeta(library, source.commit, new Date());
  await writeData(renderModules(library), meta);
  for (const warning of library.warnings) {
    console.warn(`warning: ${warning}`);
  }
  console.log(
    `${meta.classCount} classes, ${meta.enumCount} enums, ${meta.globalFunctionCount} global functions, ` +
      `${meta.unresolvedTypes.length} unresolved types, ${meta.warningCount} warnings (commit ${source.commit}).`,
  );
}
