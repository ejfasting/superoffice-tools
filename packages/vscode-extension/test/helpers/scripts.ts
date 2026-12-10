import type { ScriptFolder, ScriptInfo } from "../../src/shared/explorer/explorerData";

/**
 * Builds a script as the explorer lists it.
 * @param primaryKey - The script's primary key; also used as its `ejscriptId`.
 * @param name - The script name; also used as its include ID.
 * @param path - The folder path, `""` for the root.
 * @param hierarchyId - The folder's ID, or `undefined` when the archive gave none.
 * @returns The script.
 */
export function script(
  primaryKey: number,
  name: string,
  path = "",
  hierarchyId?: number,
): ScriptInfo {
  return {
    primaryKey,
    name,
    path,
    includeId: name,
    ejscriptId: String(primaryKey),
    hierarchyId,
    columns: {},
  };
}

/**
 * Builds a script folder as the `Scripts` hierarchy domain lists it.
 * @param hierarchyId - The folder's ID.
 * @param name - The folder name.
 * @param parentId - The parent folder's ID, or `undefined` for a top-level folder.
 * @returns The folder.
 */
export function folder(hierarchyId: number, name: string, parentId?: number): ScriptFolder {
  return { hierarchyId, parentId, name };
}
