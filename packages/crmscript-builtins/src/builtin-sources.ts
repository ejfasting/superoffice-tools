import type { BuiltinLibrary } from "./library-convert.js";

/** Where SuperOffice keeps the CRMScript reference as DocFX YAML. */
export const DOCS_SOURCE = {
  repository: "SuperOfficeDocs/docs",
  path: "api-sources/crmscript",
} as const;

export const LATEST_COMMIT_URL = `https://api.github.com/repos/${DOCS_SOURCE.repository}/commits?path=${DOCS_SOURCE.path}&per_page=1`;

export function folderListingUrl(commit: string): string {
  return `https://api.github.com/repos/${DOCS_SOURCE.repository}/contents/${DOCS_SOURCE.path}?ref=${commit}`;
}

export function rawFileUrl(commit: string, name: string): string {
  return `https://raw.githubusercontent.com/${DOCS_SOURCE.repository}/${commit}/${DOCS_SOURCE.path}/${encodeURIComponent(name)}`;
}

export function isSourceFile(name: string): boolean {
  return name.endsWith(".yml");
}

export interface BuiltinsMeta {
  readonly source: string;
  /** The last commit that changed the source folder, or `local` for files read from disk. */
  readonly commit: string;
  readonly generatedAt: string;
  readonly classCount: number;
  readonly enumCount: number;
  readonly globalFunctionCount: number;
  readonly methodCount: number;
  readonly unresolvedTypes: readonly string[];
  readonly skippedFiles: readonly string[];
  readonly warningCount: number;
}

export function buildMeta(
  library: BuiltinLibrary,
  commit: string,
  generatedAt: Date,
): BuiltinsMeta {
  const classes = library.namespaces.flatMap((namespace) => namespace.classes);
  return {
    source: `https://github.com/${DOCS_SOURCE.repository}/tree/main/${DOCS_SOURCE.path}`,
    commit,
    generatedAt: generatedAt.toISOString(),
    classCount: classes.length,
    enumCount: library.namespaces.reduce((count, namespace) => count + namespace.enums.length, 0),
    globalFunctionCount: library.globals.length,
    methodCount: classes.reduce((count, definition) => count + definition.methods.length, 0),
    unresolvedTypes: library.unresolved,
    skippedFiles: library.skippedFiles,
    warningCount: library.warnings.length,
  };
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The commit recorded in a parsed `meta.json`, if it has one. */
export function commitOfMeta(json: unknown): string | undefined {
  return isRecord(json) && typeof json.commit === "string" ? json.commit : undefined;
}

/** The SHA of the first commit in a GitHub commits response. */
export function latestCommitSha(json: unknown): string {
  const first: unknown = Array.isArray(json) ? json[0] : undefined;
  if (!isRecord(first) || typeof first.sha !== "string") {
    throw new Error("GitHub returned no commit for the CRMScript documentation folder.");
  }
  return first.sha;
}

/** The file names in a GitHub contents response for a folder. */
export function listedFileNames(json: unknown): string[] {
  if (!Array.isArray(json)) {
    throw new Error("GitHub did not return a folder listing.");
  }
  return json.flatMap((entry: unknown) =>
    isRecord(entry) && entry.type === "file" && typeof entry.name === "string" ? [entry.name] : [],
  );
}
