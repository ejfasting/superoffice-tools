import type {
  ExtraTable,
  ScriptFolder,
  ScriptFolderEntry,
  ScriptInfo,
  ScriptLeafEntry,
  ScriptTreeEntry,
} from "./explorerData";

/**
 * The script root. The archive's `path` starts with it (`#Scripts/javascripts`), and downloads are
 * saved under it. Other kinds, such as triggers, can get their own root next to it later.
 */
export const SCRIPTS_ROOT_NAME = "#Scripts";
/**
 * The root's folder ID: the one SuperOffice gives a script it creates at the root, so a new script
 * in `#Scripts` is listed there in SuperOffice. The archive reports root scripts with ID 0, and
 * top-level folders have parent -1, so any ID of 0 or less counts as the root.
 */
const SCRIPTS_ROOT_ID = -1;

interface MutableFolder {
  readonly name: string;
  readonly hierarchyId: number | undefined;
  readonly folders: MutableFolder[];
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
 * Builds the folder tree shown in the Scripts explorer: one `#Scripts` root holding every folder,
 * empty ones included, with each script in the folder its `hierarchyId` names. A `hierarchyId` of
 * 0 or less means the script is in `#Scripts` itself. A script whose folder is not listed is placed
 * by its path instead, so no script is left out.
 * Each level lists folders first, then scripts, both sorted by name.
 * @param folders - Folders as listed by the `Scripts` hierarchy domain.
 * @param scripts - Scripts as listed by the archive.
 * @returns The top-level entries of the tree.
 */
export function buildScriptTree(
  folders: readonly ScriptFolder[],
  scripts: readonly ScriptInfo[],
): ScriptTreeEntry[] {
  const top = newFolder("", undefined);
  const scriptsRoot = newFolder(SCRIPTS_ROOT_NAME, SCRIPTS_ROOT_ID);
  top.folders.push(scriptsRoot);
  const byId = linkFolders(scriptsRoot, folders);

  for (const script of scripts) {
    folderOf(script, scriptsRoot, byId).scripts.push(script);
  }

  return toEntries(top, "");
}

/**
 * Finds the folder a script belongs in.
 * @param script - The script.
 * @param scriptsRoot - The `#Scripts` folder.
 * @param byId - The listed folders, by ID.
 * @returns The folder named by the script's `hierarchyId`, `#Scripts` for an ID of 0 or less, or
 * the folder at the script's path when its folder is not listed.
 */
function folderOf(
  script: ScriptInfo,
  scriptsRoot: MutableFolder,
  byId: ReadonlyMap<number, MutableFolder>,
): MutableFolder {
  const id = script.hierarchyId;
  if (id !== undefined && id <= 0) {
    return scriptsRoot;
  }
  return (id === undefined ? undefined : byId.get(id)) ?? folderAtPath(scriptsRoot, script.path);
}

function newFolder(name: string, hierarchyId: number | undefined): MutableFolder {
  return { name, hierarchyId, folders: [], scripts: [] };
}

/**
 * Puts every folder under its parent, or under `root` when the parent is not listed.
 * @param root - The script root.
 * @param folders - The listed folders.
 * @returns The folders that can be reached from `root`, by ID.
 */
function linkFolders(
  root: MutableFolder,
  folders: readonly ScriptFolder[],
): Map<number, MutableFolder> {
  const linked = folders.map((folder) => ({
    folder,
    node: newFolder(folder.name, folder.hierarchyId),
  }));
  const nodes = new Map(linked.map(({ folder, node }) => [folder.hierarchyId, node]));
  for (const { folder, node } of linked) {
    const parent = folder.parentId === undefined ? undefined : nodes.get(folder.parentId);
    (parent ?? root).folders.push(node);
  }
  // Folders whose parents form a loop never reach the root; leaving them out means their
  // scripts are placed by path instead of disappearing.
  const reachable = new Map<number, MutableFolder>();
  const visit = (folder: MutableFolder): void => {
    for (const child of folder.folders) {
      if (child.hierarchyId !== undefined && !reachable.has(child.hierarchyId)) {
        reachable.set(child.hierarchyId, child);
        visit(child);
      }
    }
  };
  visit(root);
  return reachable;
}

/**
 * Finds the folder at a path under `#Scripts`, matching folder names, and creates the missing ones.
 * @param scriptsRoot - The `#Scripts` folder.
 * @param path - A script's folder path, for example `#Scripts/Customer/Hooks`. A path without the
 * leading `#Scripts` is read from `#Scripts` too.
 * @returns The folder.
 */
function folderAtPath(scriptsRoot: MutableFolder, path: string): MutableFolder {
  const segments = splitScriptPath(path);
  if (segments[0] === SCRIPTS_ROOT_NAME) {
    segments.shift();
  }
  let folder = scriptsRoot;
  for (const segment of segments) {
    let child = folder.folders.find((candidate) => candidate.name === segment);
    if (!child) {
      child = newFolder(segment, undefined);
      folder.folders.push(child);
    }
    folder = child;
  }
  return folder;
}

function toEntries(folder: MutableFolder, path: string): ScriptTreeEntry[] {
  const folders = [...folder.folders]
    .sort((a, b) => compareNames(a.name, b.name))
    .map((child): ScriptFolderEntry => {
      const childPath = path ? `${path}/${child.name}` : child.name;
      return {
        kind: "folder",
        hierarchyId: child.hierarchyId,
        name: child.name,
        path: childPath,
        children: toEntries(child, childPath),
      };
    });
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
 * Describes what a folder holds directly, for the tooltip of its item count.
 * @param children - The folder's entries.
 * @returns For example `3 items (1 folder, 2 scripts)`, or `0 items` for an empty folder.
 */
export function describeFolderContents(children: readonly ScriptTreeEntry[]): string {
  const total = plural(children.length, "item");
  if (children.length === 0) {
    return total;
  }
  const folders = children.filter((child) => child.kind === "folder").length;
  return `${total} (${plural(folders, "folder")}, ${plural(children.length - folders, "script")})`;
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Lists the scripts that the tree shows inside a folder or any of its subfolders.
 * @param entries - The tree.
 * @param folderPath - Path of the folder in the tree, for example `#Scripts/Customer/Hooks`.
 * @returns The scripts below that folder, or none when the tree has no such folder.
 */
export function scriptsInFolder(
  entries: readonly ScriptTreeEntry[],
  folderPath: string,
): ScriptInfo[] {
  const wanted = splitScriptPath(folderPath).join("/");
  for (const entry of entries) {
    if (entry.kind !== "folder") {
      continue;
    }
    if (entry.path === wanted) {
      return scriptsIn(entry.children);
    }
    if (wanted.startsWith(`${entry.path}/`)) {
      return scriptsInFolder(entry.children, wanted);
    }
  }
  return [];
}

/**
 * Finds a folder in the tree by its SuperOffice ID.
 * @param entries - The tree.
 * @param hierarchyId - The folder's ID; -1 is the `#Scripts` root.
 * @returns The folder, or `undefined` when the tree has none with that ID.
 */
export function findFolderById(
  entries: readonly ScriptTreeEntry[],
  hierarchyId: number,
): ScriptFolderEntry | undefined {
  for (const entry of entries) {
    if (entry.kind !== "folder") {
      continue;
    }
    if (entry.hierarchyId === hierarchyId) {
      return entry;
    }
    const found = findFolderById(entry.children, hierarchyId);
    if (found) {
      return found;
    }
  }
  return undefined;
}

function scriptsIn(entries: readonly ScriptTreeEntry[]): ScriptInfo[] {
  return entries.flatMap((entry) =>
    entry.kind === "folder" ? scriptsIn(entry.children) : [entry.script],
  );
}

/**
 * Keeps the scripts whose name matches the query, with the folders that lead to them.
 * A folder whose own name matches keeps all of its content, except `#Scripts`, which holds every
 * script: matching its name would keep everything.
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
    if (entry.hierarchyId !== SCRIPTS_ROOT_ID && entry.name.toLowerCase().includes(needle)) {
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
