import type {
  ExtraTable,
  ScriptFolderEntry,
  ScriptInfo,
  ScriptLeafEntry,
  ScriptTreeEntry,
} from "./explorerData";

interface MutableFolder {
  readonly name: string;
  readonly path: string;
  readonly folders: Map<string, MutableFolder>;
  readonly scripts: ScriptInfo[];
}

/**
 * Splits a script folder path into its non-empty segments.
 * @param path - A folder path such as `/Customer//Hooks/`.
 * @returns The segments, for example `["Customer", "Hooks"]`.
 */
export function splitScriptPath(path: string): string[] {
  return path.split("/").filter(Boolean);
}

/**
 * Builds the folder tree shown in the Scripts explorer.
 * Each level lists folders first, then scripts, both sorted by name.
 * @param scripts - Scripts as listed by the archive.
 * @returns The top-level entries of the tree.
 */
export function buildScriptTree(scripts: readonly ScriptInfo[]): ScriptTreeEntry[] {
  const root: MutableFolder = { name: "", path: "", folders: new Map(), scripts: [] };

  for (const script of scripts) {
    let folder = root;
    for (const segment of splitScriptPath(script.path)) {
      let child = folder.folders.get(segment);
      if (!child) {
        const path = folder.path ? `${folder.path}/${segment}` : segment;
        child = { name: segment, path, folders: new Map(), scripts: [] };
        folder.folders.set(segment, child);
      }
      folder = child;
    }
    folder.scripts.push(script);
  }

  return toEntries(root);
}

function toEntries(folder: MutableFolder): ScriptTreeEntry[] {
  const folders = [...folder.folders.values()]
    .sort((a, b) => compareNames(a.name, b.name))
    .map((child): ScriptFolderEntry => ({
      kind: "folder",
      name: child.name,
      path: child.path,
      children: toEntries(child),
    }));
  const scripts = [...folder.scripts]
    .sort((a, b) => compareNames(a.name, b.name))
    .map((script): ScriptLeafEntry => ({ kind: "script", script }));
  return [...folders, ...scripts];
}

function compareNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
}

/**
 * Counts the scripts in a tree, including those in subfolders.
 * @param entries - The tree.
 * @returns The number of scripts.
 */
export function countScripts(entries: readonly ScriptTreeEntry[]): number {
  return entries.reduce(
    (total, entry) => total + (entry.kind === "folder" ? countScripts(entry.children) : 1),
    0,
  );
}

/**
 * Lists the scripts that are inside a folder or any of its subfolders.
 * @param scripts - All scripts.
 * @param folderPath - Path of the folder, for example `Customer/Hooks`.
 * @returns The scripts below that folder.
 */
export function scriptsInFolder(scripts: readonly ScriptInfo[], folderPath: string): ScriptInfo[] {
  const folder = splitScriptPath(folderPath);
  return scripts.filter((script) => {
    const path = splitScriptPath(script.path);
    return folder.every((segment, index) => path[index] === segment);
  });
}

/**
 * Keeps the scripts whose name matches the query, with the folders that lead to them.
 * A folder whose own name matches keeps all of its content.
 * @param entries - The tree to filter.
 * @param query - Text to look for, case-insensitive. Blank keeps everything.
 * @returns The filtered tree.
 */
export function filterScriptTree(
  entries: readonly ScriptTreeEntry[],
  query: string,
): ScriptTreeEntry[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return [...entries];
  }

  return entries.flatMap((entry): ScriptTreeEntry[] => {
    if (entry.kind === "script") {
      return entry.script.name.toLowerCase().includes(needle) ? [entry] : [];
    }
    if (entry.name.toLowerCase().includes(needle)) {
      return [entry];
    }
    const children = filterScriptTree(entry.children, needle);
    return children.length > 0 ? [{ ...entry, children }] : [];
  });
}

/**
 * Keeps the extra tables whose name, or one of whose field names, matches the query.
 * @param tables - The tables to filter.
 * @param query - Text to look for, case-insensitive. Blank keeps everything.
 * @returns The matching tables.
 */
export function filterExtraTables(tables: readonly ExtraTable[], query: string): ExtraTable[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return [...tables];
  }
  return tables.filter(
    (table) =>
      table.name.toLowerCase().includes(needle) ||
      table.fields.some((field) => field.name.toLowerCase().includes(needle)),
  );
}
