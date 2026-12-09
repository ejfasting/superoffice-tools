import { splitScriptPath } from "./scriptTree";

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

/**
 * Tells whether a path segment names a file or folder in its parent, and nothing else.
 * @param segment - One segment, without `/`.
 * @returns `true` when the segment is safe to join.
 */
function isPlainName(segment: string): boolean {
  return segment !== "" && segment !== "." && segment !== ".." && !segment.includes("\\");
}
