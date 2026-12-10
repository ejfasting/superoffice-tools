import { Disposable, Uri, ViewColumn, WebviewPanel, window } from "vscode";
import type { WebviewKind } from "../shared/webviewProtocol/messages";
import { renderWebviewHtml, webviewOptions } from "./webviewAssets";

/** An open editor tab with its own state. */
export interface OpenTab<State, ToWebview> {
  readonly panel: WebviewPanel;
  /** What the tab shows; kept here so it can be re-sent whenever the webview reloads. */
  state: State;
  /** Posts a message to the tab's webview. Does nothing once the tab is closed. */
  post(message: ToWebview): void;
  /** Whether the tab was closed, for work that finishes after the user or a sign-out closed it. */
  readonly closed: boolean;
}

/** What every tab of one kind shares. */
export interface TabKind {
  /** The webview panel's view type, for example `ejfasting.details`. */
  readonly viewType: string;
  /** Which React view the tab shows. */
  readonly view: WebviewKind;
  /** The HTML document title. */
  readonly documentTitle: string;
}

/**
 * Editor tabs of one kind, one per key: a key that already has a tab reuses it. Each tab loads the
 * React app, passes the webview's messages to `onMessage` and is forgotten when closed.
 */
export class WebviewTabs<State, FromWebview, ToWebview> implements Disposable {
  private readonly tabs = new Map<string, OpenTab<State, ToWebview>>();

  /**
   * @param extensionUri - The extension's root URI.
   * @param kind - The view type, React view and document title of the tabs.
   * @param onMessage - Handles a message from a tab's webview.
   */
  constructor(
    private readonly extensionUri: Uri,
    private readonly kind: TabKind,
    private readonly onMessage: (
      tab: OpenTab<State, ToWebview>,
      message: FromWebview,
    ) => Promise<void> | void,
  ) {}

  /**
   * Finds the open tab for a key.
   * @param key - The tab's key.
   * @returns The tab, or `undefined` when there is none.
   */
  public get(key: string): OpenTab<State, ToWebview> | undefined {
    return this.tabs.get(key);
  }

  /**
   * Opens a new tab in the active editor column.
   * @param key - The tab's key; a tab already open under it is replaced in the registry.
   * @param title - The tab title.
   * @param state - The tab's initial state.
   * @returns The new tab.
   */
  public open(key: string, title: string, state: State): OpenTab<State, ToWebview> {
    const panel = window.createWebviewPanel(this.kind.viewType, title, ViewColumn.Active, {
      ...webviewOptions(this.extensionUri),
      enableFindWidget: true,
    });
    panel.iconPath = Uri.joinPath(this.extensionUri, "resources", "logo.svg");
    panel.webview.html = renderWebviewHtml(
      panel.webview,
      this.extensionUri,
      this.kind.view,
      this.kind.documentTitle,
    );

    let disposed = false;
    const tab: OpenTab<State, ToWebview> = {
      panel,
      state,
      post: (message) => {
        if (!disposed) {
          void panel.webview.postMessage(message);
        }
      },
      get closed() {
        return disposed;
      },
    };
    const messageListener = panel.webview.onDidReceiveMessage((message: FromWebview) =>
      this.onMessage(tab, message),
    );
    panel.onDidDispose(() => {
      disposed = true;
      messageListener.dispose();
      this.forget(tab);
    });
    this.tabs.set(key, tab);
    return tab;
  }

  /**
   * Moves an open tab to another key, for example when a new item is saved and gets its ID, so
   * opening that item later brings this tab to the front.
   * @param tab - The tab.
   * @param key - The new key; a tab already open under it is replaced in the registry.
   */
  public rekey(tab: OpenTab<State, ToWebview>, key: string): void {
    if (tab.closed) {
      return;
    }
    this.forget(tab);
    this.tabs.set(key, tab);
  }

  /**
   * Closes every tab, for example when the user signs out or switches tenant.
   */
  public closeAll(): void {
    [...this.tabs.values()].forEach((tab) => tab.panel.dispose());
    this.tabs.clear();
  }

  public dispose(): void {
    this.closeAll();
  }

  /**
   * Removes a tab from the registry, under whichever key it is.
   * @param tab - The tab.
   */
  private forget(tab: OpenTab<State, ToWebview>): void {
    for (const [key, open] of this.tabs) {
      if (open === tab) {
        this.tabs.delete(key);
      }
    }
  }
}
