import type { ExplorerState, ExtraTable, ScriptInfo } from "./explorerData";

/** Which React view a webview shows. Set on the root element by the extension. */
export type WebviewKind = "explorer" | "details";

/** Messages the explorer sidebar sends to the extension. */
export type ExplorerToExtensionMessage =
  | { readonly type: "ready" }
  | { readonly type: "refresh" }
  | { readonly type: "openScript"; readonly primaryKey: number }
  | { readonly type: "downloadScript"; readonly primaryKey: number }
  | { readonly type: "downloadFolder"; readonly path: string }
  | { readonly type: "openExtraTable"; readonly name: string };

/** Messages the extension sends to the explorer sidebar. A union with one member, so more messages can be added. */
export type ExtensionToExplorerMessage = { readonly type: "state"; readonly state: ExplorerState };

/** What a details panel shows. */
export type DetailsContent =
  | { readonly kind: "script"; readonly script: ScriptInfo }
  | { readonly kind: "extraTable"; readonly table: ExtraTable };

/** Messages a details panel sends to the extension. */
export type DetailsToExtensionMessage =
  | { readonly type: "ready" }
  | { readonly type: "downloadScript"; readonly primaryKey: number };

/** Messages the extension sends to a details panel. A union with one member, so more messages can be added. */
export type ExtensionToDetailsMessage = {
  readonly type: "show";
  readonly content: DetailsContent;
};

/**
 * Context attached to explorer items with `data-vscode-context`, passed to `webview/context` menu commands.
 * `webviewSection` is what the menu `when` clauses match on.
 */
export type ExplorerItemContext =
  | {
      readonly webviewSection: "script";
      readonly primaryKey: number;
      readonly preventDefaultContextMenuItems: true;
    }
  | {
      readonly webviewSection: "folder";
      readonly path: string;
      readonly preventDefaultContextMenuItems: true;
    };
