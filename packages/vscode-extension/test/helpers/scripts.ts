import type { ScriptInfo } from "../../src/shared/explorer/explorerData";

/**
 * Builds a script as the explorer lists it.
 * @param primaryKey - The script's primary key; also used as its `ejscriptId`.
 * @param name - The script name; also used as its include ID.
 * @param path - The folder path, `""` for the root.
 * @returns The script.
 */
export function script(primaryKey: number, name: string, path = ""): ScriptInfo {
  return { primaryKey, name, path, includeId: name, ejscriptId: String(primaryKey), columns: {} };
}
