import type { ApiKind, ApiOperation, ApiParameter } from "@ejfasting/webapi-spec";
import type { EndpointGroup } from "./apiEndpoints";
import type { RequestInput } from "./apiRequest";
import type { ExplorerState, ExtraTable, LoadState, ScriptInfo } from "./explorerData";
import type { ApiResponse } from "./responseFormat";

/** Which React view a webview shows. Set on the root element by the extension. */
export type WebviewKind = "explorer" | "details" | "request";

/** Messages the explorer sidebar sends to the extension. */
export type ExplorerToExtensionMessage =
  | { readonly type: "ready" }
  | { readonly type: "refresh" }
  | { readonly type: "openScript"; readonly primaryKey: number }
  | { readonly type: "downloadScript"; readonly primaryKey: number }
  | { readonly type: "downloadFolder"; readonly path: string }
  | { readonly type: "openExtraTable"; readonly name: string }
  | { readonly type: "openEndpoint"; readonly id: string };

/** Messages the extension sends to the explorer sidebar. */
export type ExtensionToExplorerMessage =
  | { readonly type: "state"; readonly state: ExplorerState }
  | { readonly type: "endpoints"; readonly endpoints: LoadState<readonly EndpointGroup[]> };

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

/** What a request tab shows: one endpoint, and where requests go. */
export interface RequestTabContent {
  readonly kind: ApiKind;
  readonly operation: ApiOperation;
  /** Optional headers every endpoint accepts, such as `SO-Language`. */
  readonly commonHeaders: readonly ApiParameter[];
  /** The body to start with: a skeleton built from the schema, or an empty string. */
  readonly initialBody: string;
  /** The signed-in tenant's WebAPI address, shown in the tab and used to preview the URL. */
  readonly webApiUri: string;
  /** Whether sending asks for confirmation first. */
  readonly mutating: boolean;
}

/** What happened to the last request sent from a request tab. */
export type RequestOutcome =
  | { readonly kind: "sending"; readonly method: string; readonly url: string }
  | {
      readonly kind: "response";
      readonly method: string;
      readonly url: string;
      readonly response: ApiResponse;
    }
  | {
      readonly kind: "error";
      readonly method: string;
      readonly url: string;
      readonly message: string;
    };

/** Messages a request tab sends to the extension. */
export type RequestToExtensionMessage =
  | { readonly type: "ready" }
  | { readonly type: "send"; readonly input: RequestInput }
  | { readonly type: "openResponseInEditor" }
  | { readonly type: "copy"; readonly text: string };

/** Messages the extension sends to a request tab. */
export type ExtensionToRequestMessage =
  | { readonly type: "show"; readonly content: RequestTabContent }
  | { readonly type: "outcome"; readonly outcome: RequestOutcome | undefined };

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
