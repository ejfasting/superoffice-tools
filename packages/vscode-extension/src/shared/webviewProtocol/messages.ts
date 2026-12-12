import type { ApiKind, ApiOperation, ApiParameter } from "@ejfasting/webapi-spec";
import type { RequestInput } from "../webapiTester/apiRequest";
import type { ChangedScriptItem } from "../explorer/changedScripts";
import type { ExplorerState, ExtraTable, LoadState } from "../explorer/explorerData";
import type { ScriptFormData, ScriptFormValues } from "../scriptDetails/scriptForm";
import type { ApiResponse } from "../webapiTester/responseFormat";

/**
 * The typed messages between the extension host and its webviews. Every webview says `ready` once
 * it listens, and again after each reload; the host then sends what the view shows.
 *
 * Request tabs, for one send:
 * 1. The tab builds the request itself only for feedback: the URL preview and the list of problems.
 * 2. It sends `sendRequest` with the raw input.
 * 3. The host builds the request again (the host's check is the one that counts), asks for
 *    confirmation when the request may change data, and posts the outcome: `sending`, then
 *    `response` or `error`.
 * The host keeps the full response body, so Copy and Open in editor always use all of it.
 */

/** Which React view a webview shows. Set on the root element by the extension. */
export type WebviewKind = "explorer" | "details" | "request";

/** Sent by every webview once it listens for messages, and again after each reload. */
export interface ReadyMessage {
  readonly type: "ready";
}

/** Asks the host to download a script into the workspace. Sent by the explorer and by script details. */
export interface DownloadScriptMessage {
  readonly type: "downloadScript";
  readonly primaryKey: number;
}

// Explorer sidebar

/** Asks the host to fetch scripts, extra tables and endpoints again. */
export interface RefreshMessage {
  readonly type: "refresh";
}

/** Asks the host to open a script's details tab. */
export interface OpenScriptMessage {
  readonly type: "openScript";
  readonly primaryKey: number;
}

/** Asks the host to download every script in a folder, including subfolders. */
export interface DownloadFolderMessage {
  readonly type: "downloadFolder";
  readonly path: string;
}

/** Asks the host to open a form for a new script in a folder. */
export interface NewScriptMessage {
  readonly type: "newScript";
  /** The folder's ID; the host looks the folder up again before using it. */
  readonly hierarchyId: number;
}

/** Asks the host to open an extra table's details tab. */
export interface OpenExtraTableMessage {
  readonly type: "openExtraTable";
  readonly name: string;
}

/** Asks the host to open a request tab for a WebAPI endpoint. */
export interface OpenEndpointMessage {
  readonly type: "openEndpoint";
  /** The operation id from the catalog. */
  readonly id: string;
}

/** Asks the host to open a diff of a changed script against its stored SuperOffice version. Sent by the Changes tab. */
export interface OpenChangeMessage {
  readonly type: "openChange";
  /** The script's workspace-relative path; the host looks it up again in the changed scripts. */
  readonly path: string;
}

/** Asks the host to open a changed script's local file. Sent by the Changes tab. */
export interface OpenChangedFileMessage {
  readonly type: "openChangedFile";
  /** The script's workspace-relative path; the host looks it up again in the changed scripts. */
  readonly path: string;
}

/** Asks the host to confirm and discard the local changes to a script. Sent by the Changes tab. */
export interface DiscardChangeMessage {
  readonly type: "discardChange";
  /** The script's workspace-relative path; the host looks it up again in the changed scripts. */
  readonly path: string;
}

/** Asks the host to confirm and upload a changed script to SuperOffice. Sent by the Changes tab. */
export interface UploadChangeMessage {
  readonly type: "uploadChange";
  /** The script's workspace-relative path; the host looks it up again in the changed scripts. */
  readonly path: string;
}

/**
 * Asks the host to confirm and upload every changed script that can be uploaded. Sent by the
 * Changes tab's Upload All button. The host takes the scripts from its own list.
 */
export interface UploadAllChangesMessage {
  readonly type: "uploadAllChanges";
}

/** Messages the explorer sidebar sends to the extension. */
export type ExplorerToExtensionMessage =
  | ReadyMessage
  | RefreshMessage
  | OpenScriptMessage
  | DownloadScriptMessage
  | DownloadFolderMessage
  | NewScriptMessage
  | OpenExtraTableMessage
  | OpenEndpointMessage
  | OpenChangeMessage
  | OpenChangedFileMessage
  | DiscardChangeMessage
  | UploadChangeMessage
  | UploadAllChangesMessage;

/** Gives the explorer everything it shows. Sent after `ready` and whenever the data changes. */
export interface ExplorerStateMessage {
  readonly type: "state";
  readonly state: ExplorerState;
}

/**
 * Gives the explorer's Changes tab the changed scripts. Sent after `ready` and whenever the list
 * changes; empty when no folder is open.
 */
export interface ChangedScriptsMessage {
  readonly type: "changedScripts";
  readonly items: readonly ChangedScriptItem[];
}

/** Messages the extension sends to the explorer sidebar. */
export type ExtensionToExplorerMessage = ExplorerStateMessage | ChangedScriptsMessage;

// Details tabs

/**
 * A script details tab: a form for a saved script, or for a new one before its first save.
 * The host keeps the entity and the folder ID; the tab only edits the form's values.
 */
export interface ScriptFormContent {
  readonly kind: "script";
  /** The script's primary key, or `undefined` while a new script is not saved yet. */
  readonly primaryKey: number | undefined;
  /** The script's values from SuperOffice, or the default values of a new script. */
  readonly load: LoadState<ScriptFormData>;
  /** Whether a save is running; the tab disables Save meanwhile. */
  readonly saving: boolean;
  /** Why the last save failed, or `undefined`. */
  readonly saveError: string | undefined;
}

/** An extra table details tab: the table's fields. */
export interface ExtraTableContent {
  readonly kind: "extraTable";
  readonly table: ExtraTable;
}

/** What a details tab shows. */
export type DetailsContent = ScriptFormContent | ExtraTableContent;

/** Asks the host to load the script again, after loading it failed. */
export interface ReloadScriptMessage {
  readonly type: "reloadScript";
}

/** Asks the host to confirm and save the script form. */
export interface SaveScriptMessage {
  readonly type: "saveScript";
  readonly values: ScriptFormValues;
}

/** Messages a details tab sends to the extension. */
export type DetailsToExtensionMessage =
  | ReadyMessage
  | DownloadScriptMessage
  | ReloadScriptMessage
  | SaveScriptMessage;

/** Gives a details tab what it shows. Sent after `ready` and whenever a script form's state changes. */
export interface ShowDetailsMessage {
  readonly type: "show";
  readonly content: DetailsContent;
}

/** Messages the extension sends to a details tab. A union with one member, so more messages can be added. */
export type ExtensionToDetailsMessage = ShowDetailsMessage;

// Request tabs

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

/** The method and URL a request went to. */
export interface RequestTarget {
  readonly method: string;
  readonly url: string;
}

/** What happened to the last request sent from a request tab. */
export type RequestOutcome = RequestTarget &
  (
    | { readonly kind: "sending" }
    | { readonly kind: "response"; readonly response: ApiResponse }
    | { readonly kind: "error"; readonly message: string }
  );

/** Asks the host to check, confirm if needed, and send the request built from the tab's input. */
export interface SendRequestMessage {
  readonly type: "sendRequest";
  readonly input: RequestInput;
}

/** Asks the host to open the last response's full body in an editor. */
export interface OpenResponseInEditorMessage {
  readonly type: "openResponseInEditor";
}

/** Asks the host to copy the last response's full body to the clipboard. */
export interface CopyResponseMessage {
  readonly type: "copyResponse";
}

/** Messages a request tab sends to the extension. */
export type RequestToExtensionMessage =
  | ReadyMessage
  | SendRequestMessage
  | OpenResponseInEditorMessage
  | CopyResponseMessage;

/** Gives a request tab its endpoint. Sent after `ready`. */
export interface ShowRequestMessage {
  readonly type: "show";
  readonly content: RequestTabContent;
}

/** Gives a request tab the last request's outcome, or `undefined` before the first. Sent after `ready` and as a request progresses. */
export interface RequestOutcomeMessage {
  readonly type: "outcome";
  readonly outcome: RequestOutcome | undefined;
}

/** Messages the extension sends to a request tab. */
export type ExtensionToRequestMessage = ShowRequestMessage | RequestOutcomeMessage;

// Explorer context menus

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
      /**
       * The folder's ID, or `undefined` for a folder made from a script's path. The New Script menu
       * entry is only offered when it is set: no folder has ID 0, which a `when` clause reads as false.
       */
      readonly hierarchyId: number | undefined;
      readonly preventDefaultContextMenuItems: true;
    }
  | {
      readonly webviewSection: "change";
      /** The changed script's workspace-relative path; the command looks it up again. */
      readonly path: string;
      readonly preventDefaultContextMenuItems: true;
    };
