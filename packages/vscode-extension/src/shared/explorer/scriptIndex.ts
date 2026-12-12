import { isRecord, parseJson } from "../unknownValue";
import { isSafeIndexEntry } from "./scriptFilePath";

/**
 * `.superoffice/index.json`: which downloaded file has which stored SuperOffice version. Keys are
 * paths relative to the workspace folder, as `ScriptOriginalStore` writes them
 * (`/Customer/Hooks/onSave.crmscript`, without the leading `/` when the workspace is a filesystem or
 * drive root); values are the SHA1 of the stored version.
 */
export type ScriptIndex = Readonly<Record<string, string>>;

/** The result of reading `index.json`. */
export interface ParsedScriptIndex {
  /** The safe entries. */
  readonly index: ScriptIndex;
  /** How many entries were left out because their path or hash is not valid. */
  readonly dropped: number;
}

/**
 * Reads the text of `index.json`. The file comes with the workspace, so entries whose path or hash
 * could leave their folder are left out (see `isSafeIndexEntry`), with the other invalid ones.
 * @param text - The file's content.
 * @returns The safe entries and how many were left out, or `undefined` when the text is not a JSON object.
 */
export function parseScriptIndex(text: string): ParsedScriptIndex | undefined {
  const value = parseJson(text);
  if (!isRecord(value)) {
    return undefined;
  }
  const index = Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" && isSafeIndexEntry(entry[0], entry[1]),
    ),
  );
  return { index, dropped: Object.keys(value).length - Object.keys(index).length };
}

/**
 * The index key of a file inside the workspace folder.
 * @param rootPath - The workspace folder's path, for example `/home/me/scripts`.
 * @param filePath - The file's path, inside the folder.
 * @returns The key, for example `/Customer/Hooks/onSave.crmscript`.
 */
export function indexKeyOf(rootPath: string, filePath: string): string {
  return filePath.slice(rootPath.length);
}

/**
 * The path of the file an index key names. Joined, not concatenated: a key without a leading slash
 * must not extend the folder's own name.
 * @param rootPath - The workspace folder's path.
 * @param key - The index key.
 * @returns The file's path.
 */
export function filePathOf(rootPath: string, key: string): string {
  return `${rootPath.replace(/\/+$/, "")}/${key.replace(/^\/+/, "")}`;
}
