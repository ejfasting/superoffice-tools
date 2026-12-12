/** A changed script as the explorer's Changes tab shows it. */
export interface ChangedScriptItem {
  /** The file's workspace-relative path, for example `Customer/Hooks/onSave.crmscript`. */
  readonly path: string;
  /** The file name, for example `onSave.crmscript`. */
  readonly name: string;
  /** The folder, for example `Customer/Hooks`, or empty text for a file at the workspace root. */
  readonly folder: string;
  /**
   * Whether the index records where the script came from in SuperOffice, so it can be uploaded.
   * `false` for scripts downloaded before upload existed.
   */
  readonly linked: boolean;
}

/**
 * Splits a changed script's workspace-relative path into what the Changes tab shows.
 * @param relativePath - The workspace-relative path with `/` separators, or the script's index key
 * (the same path with a leading `/`).
 * @param linked - Whether the index records where the script came from.
 * @returns The path without a leading `/`, the file name, the folder and whether it is linked.
 */
export function toChangedScriptItem(relativePath: string, linked: boolean): ChangedScriptItem {
  const path = relativePath.replace(/^\/+/, "");
  const slash = path.lastIndexOf("/");
  return {
    path,
    name: path.slice(slash + 1),
    folder: slash < 0 ? "" : path.slice(0, slash),
    linked,
  };
}

/**
 * Keeps the changed scripts whose path contains the filter, ignoring case.
 * @param items - The changed scripts.
 * @param filter - The filter text; empty or blank keeps all.
 * @returns The matching scripts.
 */
export function filterChangedScripts(
  items: readonly ChangedScriptItem[],
  filter: string,
): readonly ChangedScriptItem[] {
  const needle = filter.trim().toLowerCase();
  return needle === "" ? items : items.filter((item) => item.path.toLowerCase().includes(needle));
}
