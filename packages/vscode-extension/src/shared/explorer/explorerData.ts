import type { EndpointGroup } from "../webapiTester/apiEndpoints";

/**
 * Plain data shapes shared by the extension host and the webviews.
 * Nothing in this folder may import `vscode` or browser globals.
 */

/** A CRMScript as listed by the archive. */
export interface ScriptInfo {
  readonly primaryKey: number;
  readonly name: string;
  /** Folder path of the script, for example `#Scripts/Customer/Hooks`. */
  readonly path: string;
  readonly includeId: string;
  readonly ejscriptId: string;
  /** ID of the script's folder, or `undefined` when the archive gave none (for example at the root). */
  readonly hierarchyId: number | undefined;
  /** Every archive column with its display value, for the details view. */
  readonly columns: Readonly<Record<string, string>>;
}

/** A script folder as SuperOffice lists it in the `Scripts` hierarchy domain. */
export interface ScriptFolder {
  readonly hierarchyId: number;
  /** The parent folder's ID; a folder whose parent is not listed sits at the top level. */
  readonly parentId: number | undefined;
  readonly name: string;
}

/** A folder in the script tree. */
export interface ScriptFolderEntry {
  readonly kind: "folder";
  /**
   * The folder's ID: 0 for the `#Scripts` root, or `undefined` for a folder made from a script's
   * path because no listed folder had the script's `hierarchyId`.
   */
  readonly hierarchyId: number | undefined;
  readonly name: string;
  /** Full folder path, for example `#Scripts/Customer/Hooks`. */
  readonly path: string;
  readonly children: readonly ScriptTreeEntry[];
}

/** A script in the script tree. */
export interface ScriptLeafEntry {
  readonly kind: "script";
  readonly script: ScriptInfo;
}

export type ScriptTreeEntry = ScriptFolderEntry | ScriptLeafEntry;

/** The type of an extra field. */
export interface ExtraFieldType {
  /** The `extra_fields.type` code, or `undefined` when it could not be decoded. */
  readonly code: number | undefined;
  /** Display name, for example `DateTime`. */
  readonly name: string;
}

/** A field of an extra table. */
export interface ExtraField {
  readonly name: string;
  readonly type: ExtraFieldType;
  readonly description: string;
}

/** An extra table with its fields. */
export interface ExtraTable {
  readonly name: string;
  readonly fields: readonly ExtraField[];
}

/** State of data that is fetched from SuperOffice. */
export type LoadState<T> =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "loaded"; readonly data: T }
  | { readonly status: "error"; readonly message: string };

/** Everything the explorer sidebar renders. */
export interface ExplorerState {
  readonly scripts: LoadState<readonly ScriptTreeEntry[]>;
  readonly extraTables: LoadState<readonly ExtraTable[]>;
  /** WebAPI endpoints for the API tab. */
  readonly endpoints: LoadState<readonly EndpointGroup[]>;
}

/** The explorer's state before anything is loaded, for example after signing out. */
export const EXPLORER_IDLE: ExplorerState = {
  scripts: { status: "idle" },
  extraTables: { status: "idle" },
  endpoints: { status: "idle" },
};

/** The explorer's state while everything is being fetched. */
export const EXPLORER_LOADING: ExplorerState = {
  scripts: { status: "loading" },
  extraTables: { status: "loading" },
  endpoints: { status: "loading" },
};
