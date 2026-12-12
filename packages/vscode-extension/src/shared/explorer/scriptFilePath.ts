import type { ScriptInfo } from "./explorerData";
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

/** The script type a downloaded file holds, named like the library's `ScriptType` values. */
export type ScriptFileType = "CRMScript" | "JavaScript";

/**
 * Tells which script type a downloaded file holds, from its extension, as downloads choose it:
 * `.crmscript` for CRMScript, `.tsfso` for TypeScript (`JavaScript` in SuperOffice).
 * @param path - The file's path or name.
 * @returns The script type, or `undefined` for any other extension.
 */
export function scriptTypeOfFile(path: string): ScriptFileType | undefined {
  if (path.endsWith(CRMSCRIPT_FILE_EXTENSION)) {
    return "CRMScript";
  }
  return path.endsWith(TYPESCRIPT_FILE_EXTENSION) ? "JavaScript" : undefined;
}

/**
 * Finds the script a downloaded file was written from, by the path {@link scriptFilePath} gives.
 * Used when the file's index entry does not record the script's ID.
 * @param scripts - The scripts the explorer lists.
 * @param relativePath - The file's workspace-relative path, without a leading `/`.
 * @returns The script, or `undefined` when none writes to that path.
 */
export function findScriptByFilePath(
  scripts: readonly ScriptInfo[],
  relativePath: string,
): ScriptInfo | undefined {
  const extension = [CRMSCRIPT_FILE_EXTENSION, TYPESCRIPT_FILE_EXTENSION].find((ext) =>
    relativePath.endsWith(ext),
  );
  if (extension === undefined) {
    return undefined;
  }
  const withoutExtension = relativePath.slice(0, -extension.length);
  return scripts.find(
    (script) => [...splitScriptPath(script.path), script.includeId].join("/") === withoutExtension,
  );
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
 * @param sha1 - The entry's SHA1 of the downloaded content, as 40 lowercase hex digits.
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

/**
 * Every path from the first segment below the folder down to the file itself, so each can be
 * checked for a symbolic link. Gives `undefined` when the file is not inside the folder.
 */
export function pathsBelowFolder(
  folderPath: string,
  filePath: string,
): readonly string[] | undefined {
  const folder = withLowerCaseDrive(folderPath).replace(/\/+$/, "");
  const file = withLowerCaseDrive(filePath);
  if (!file.startsWith(`${folder}/`)) {
    return file === folder ? [] : undefined;
  }
  const segments = file
    .slice(folder.length + 1)
    .split("/")
    .filter((segment) => segment !== "");
  return segments.map((_, index) => `${folder}/${segments.slice(0, index + 1).join("/")}`);
}

/**
 * `Uri.toString()` lowercases a Windows drive letter and `Uri.file()` keeps it, so the same file
 * can come as `/C:/repo` or `/c:/repo`. Only the drive letter is folded: other segments may be on
 * a case-sensitive file system.
 */
function withLowerCaseDrive(path: string): string {
  return /^\/[A-Z]:/.test(path) ? `/${path.charAt(1).toLowerCase()}${path.slice(2)}` : path;
}
