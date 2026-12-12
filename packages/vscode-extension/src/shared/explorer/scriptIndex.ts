import type { CRMScriptEntity } from "@superoffice/webapi";
import { isRecord, numberField, oneOf, parseJson, stringField } from "../unknownValue";
import { isSafeIndexEntry } from "./scriptFilePath";

/** The script types whose source an upload knows where to send. */
export type LinkedScriptType = "CRMScript" | "JavaScript";

/**
 * Tells whether a value is a script type an upload can handle. Compared by name, as
 * `scriptSource.ts` does, since `shared/` only imports the library's types.
 */
const isLinkedScriptType = oneOf<LinkedScriptType>(["CRMScript", "JavaScript"]);

/** Where a downloaded file came from in SuperOffice, so an upload knows where to send it. */
export interface ScriptLink {
  /** The script's `ejscriptId` (its primary key). */
  readonly scriptId: number;
  /** The script type, which decides the field that holds the source code. */
  readonly scriptType: LinkedScriptType;
  /** The tenant the script was downloaded from, the session's `contextIdentifier`. */
  readonly tenant: string;
}

/** One file in `index.json`: its stored SuperOffice version, and where it came from. */
export interface ScriptIndexEntry {
  /** The SHA1 of the stored version, which names its file in `.superoffice/objects`. */
  readonly sha1: string;
  /**
   * Where the script came from, or `undefined` when the entry does not say: it was written before
   * downloads recorded it (a plain SHA1), or its link fields are not valid.
   */
  readonly link: ScriptLink | undefined;
}

/**
 * `.superoffice/index.json`: which downloaded file has which stored SuperOffice version. Keys are
 * paths relative to the workspace folder, as `ScriptOriginalStore` writes them
 * (`/Customer/Hooks/onSave.crmscript`, without the leading `/` when the workspace is a filesystem or
 * drive root). On disk a value is `{ sha1, scriptId, scriptType, tenant }`, or a plain SHA1 in
 * entries written before downloads recorded where a script came from.
 */
export type ScriptIndex = Readonly<Record<string, ScriptIndexEntry>>;

/** The result of reading `index.json`. */
export interface ParsedScriptIndex {
  /** The safe entries. */
  readonly index: ScriptIndex;
  /** How many entries were left out because their path or hash is not valid. */
  readonly dropped: number;
}

/**
 * Reads the text of `index.json`, in either entry shape. The file comes with the workspace, so
 * entries whose path or hash could leave their folder are left out (see `isSafeIndexEntry`), with
 * the other invalid ones. An entry with a safe hash but invalid link fields is kept, as not linked.
 * @param text - The file's content.
 * @returns The safe entries and how many were left out, or `undefined` when the text is not a JSON object.
 */
export function parseScriptIndex(text: string): ParsedScriptIndex | undefined {
  const value = parseJson(text);
  if (!isRecord(value)) {
    return undefined;
  }
  const index: Record<string, ScriptIndexEntry> = {};
  for (const [key, raw] of Object.entries(value)) {
    const entry = parseIndexEntry(raw);
    if (entry && isSafeIndexEntry(key, entry.sha1)) {
      index[key] = entry;
    }
  }
  return { index, dropped: Object.keys(value).length - Object.keys(index).length };
}

/**
 * Reads one value of `index.json`.
 * @param value - The value: a plain SHA1, or `{ sha1, scriptId, scriptType, tenant }`.
 * @returns The entry, or `undefined` when the value has no SHA1 text. The hash itself is checked
 * by the caller.
 */
function parseIndexEntry(value: unknown): ScriptIndexEntry | undefined {
  if (typeof value === "string") {
    return { sha1: value, link: undefined };
  }
  const sha1 = stringField(value, "sha1");
  return sha1 === undefined ? undefined : { sha1, link: parseScriptLink(value) };
}

/**
 * Reads the link fields of an index entry.
 * @param value - The entry object.
 * @returns The link, or `undefined` when a field is missing or not valid.
 */
function parseScriptLink(value: unknown): ScriptLink | undefined {
  const scriptId = numberField(value, "scriptId");
  const scriptType = stringField(value, "scriptType");
  const tenant = stringField(value, "tenant");
  return toScriptLink(scriptId, scriptType, tenant);
}

/**
 * Writes an index as the text of `index.json`. Linked entries get the object shape; entries that
 * are not linked keep the plain SHA1, so they read back the same.
 * @param index - The entries.
 * @returns The JSON text, indented for people reading the file.
 */
export function serializeScriptIndex(index: ScriptIndex): string {
  const json = Object.fromEntries(
    Object.entries(index).map(([key, { sha1, link }]) => [key, link ? { sha1, ...link } : sha1]),
  );
  return JSON.stringify(json, null, 2);
}

/**
 * Works out where a downloaded script came from.
 * @param scriptEntity - The script, as SuperOffice returned it.
 * @param tenant - The signed-in session's `contextIdentifier`, or `undefined` when signed out.
 * @returns The link, or `undefined` when the entity has no ID or a script type an upload cannot
 * handle, or there is no tenant.
 */
export function scriptLinkOf(
  scriptEntity: CRMScriptEntity,
  tenant: string | undefined,
): ScriptLink | undefined {
  return toScriptLink(scriptEntity.ejscriptId, scriptEntity.scriptType, tenant);
}

/**
 * Builds a link from its fields, if they are all valid.
 * @param scriptId - The script's ID; a positive whole number.
 * @param scriptType - The script type; `CRMScript` or `JavaScript`.
 * @param tenant - The tenant; not empty.
 * @returns The link, or `undefined` when a field is not valid.
 */
function toScriptLink(
  scriptId: number | undefined,
  scriptType: string | undefined,
  tenant: string | undefined,
): ScriptLink | undefined {
  if (scriptId === undefined || !Number.isInteger(scriptId) || scriptId <= 0) {
    return undefined;
  }
  if (!isLinkedScriptType(scriptType) || !tenant) {
    return undefined;
  }
  return { scriptId, scriptType, tenant };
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
