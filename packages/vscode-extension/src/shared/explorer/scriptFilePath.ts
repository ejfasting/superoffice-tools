import { splitScriptPath } from "./scriptTree";

/** The file extension of a downloaded CRMScript script. */
export const CRMSCRIPT_FILE_EXTENSION = ".crmscript";

/** The file extension of a downloaded TypeScript (JavaScript) script. */
export const TYPESCRIPT_FILE_EXTENSION = ".tsfso";

/** Matches every downloaded script file in the workspace, for a file watcher. */
export const SCRIPT_FILE_GLOB = `**/*{${CRMSCRIPT_FILE_EXTENSION},${TYPESCRIPT_FILE_EXTENSION}}`;

/** Thrown when a folder path or include ID from SuperOffice would leave the workspace folder. */
export class UnsafeScriptPathError extends Error {
  constructor(value: string) {
    super(`The script path "${value}" is not a valid path inside the workspace.`);
    this.name = "UnsafeScriptPathError";
  }
}

/**
 * Builds the workspace-relative file path of a downloaded script, `<folderPath>/<includeId><ext>`.
 * The folder path and include ID come from SuperOffice, so a segment that could climb out of the
 * workspace (`..`, `.`, or a Windows separator) is rejected instead of joined.
 * @param folderPath - The script's folder in SuperOffice, for example `Customer/Hooks`.
 * @param includeId - The script's include ID, used as the file name.
 * @param extension - The file extension, with its dot.
 * @returns The relative path, for example `Customer/Hooks/myScript.crmscript`.
 * @throws UnsafeScriptPathError when a segment is not a plain file or folder name.
 */
export function scriptFilePath(folderPath: string, includeId: string, extension: string): string {
  const folders = splitScriptPath(folderPath);
  if (!folders.every(isPlainName)) {
    throw new UnsafeScriptPathError(folderPath);
  }
  if (includeId.includes("/") || !isPlainName(includeId)) {
    throw new UnsafeScriptPathError(includeId);
  }
  return [...folders, includeId + extension].join("/");
}

/** A SHA1 as `ScriptOriginalStore` writes it: 40 lowercase hex digits. */
const SHA1_PATTERN = /^[0-9a-f]{40}$/;

/**
 * Tells whether an entry of `.superoffice/index.json` is safe to use. The file comes with the
 * workspace, so a cloned repository can bring a crafted one: its paths are written to by "Discard
 * changes" and its hashes name files to read, so neither may leave its folder.
 * @param path - The entry's key: a workspace-relative path, for example
 * `/Customer/Hooks/onSave.crmscript`. It has no leading `/` when the workspace is a filesystem or
 * drive root, whose own path ends in `/`.
 * @param sha1 - The entry's value: the SHA1 of the downloaded content, as 40 lowercase hex digits.
 * @returns `true` when the path stays inside the workspace and the hash is a SHA1.
 */
export function isSafeIndexEntry(path: string, sha1: string): boolean {
  if (!SHA1_PATTERN.test(sha1)) {
    return false;
  }
  const relative = path.startsWith("/") ? path.slice(1) : path;
  return relative.split("/").every(isPlainName);
}

/**
 * Tells whether a path segment names a file or folder in its parent, and nothing else.
 * @param segment - One segment, without `/`.
 * @returns `true` when the segment is safe to join.
 */
function isPlainName(segment: string): boolean {
  return segment !== "" && segment !== "." && segment !== ".." && !segment.includes("\\");
}
