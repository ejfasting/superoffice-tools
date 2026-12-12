import {
  CancellationToken,
  commands,
  Disposable,
  Uri,
  WebviewView,
  WebviewViewProvider,
  WebviewViewResolveContext,
} from "vscode";
import { Commands } from "../contributes/commands";
import type { IExplorerStore } from "../services/explorerStore";
import type { IChangeTracker } from "../services/changeTracker";
import type { ExplorerState } from "../shared/explorer/explorerData";
import type {
  ChangedScriptsMessage,
  ExplorerToExtensionMessage,
  ExtensionToExplorerMessage,
} from "../shared/webviewProtocol/messages";
import { renderWebviewHtml, webviewOptions } from "./webviewAssets";

/**
 * The SuperOffice explorer sidebar: a webview with Scripts, Extra Tables, API and Changes tabs.
 * It renders {@link ExplorerStore} state and the changed scripts, and turns user actions into
 * extension commands.
 */
export class ExplorerViewProvider implements WebviewViewProvider, Disposable {
  private view: WebviewView | undefined;
  private readonly disposables: Disposable[] = [];

  /**
   * @param extensionUri - The extension's root URI, for the webview's assets.
   * @param store - The scripts, extra tables and endpoints the explorer shows.
   * @param changeTracker - The changed scripts for the Changes tab, or `undefined` when no folder is open.
   */
  constructor(
    private readonly extensionUri: Uri,
    private readonly store: IExplorerStore,
    private readonly changeTracker: IChangeTracker | undefined,
  ) {
    this.disposables.push(store.onDidChange((state) => this.postState(state)));
    if (changeTracker) {
      this.disposables.push(changeTracker.onDidChangeChanges(() => this.postChanges()));
    }
  }

  public resolveWebviewView(
    webviewView: WebviewView,
    _context: WebviewViewResolveContext,
    _token: CancellationToken,
  ): void {
    this.view = webviewView;
    webviewView.webview.options = webviewOptions(this.extensionUri);
    webviewView.webview.html = renderWebviewHtml(
      webviewView.webview,
      this.extensionUri,
      "explorer",
      "SuperOffice Explorer",
    );

    const messageListener = webviewView.webview.onDidReceiveMessage(
      (message: ExplorerToExtensionMessage) => this.handleMessage(message),
    );
    webviewView.onDidDispose(() => {
      messageListener.dispose();
      this.view = undefined;
    });
  }

  public dispose(): void {
    this.disposables.forEach((disposable) => disposable.dispose());
  }

  private async handleMessage(message: ExplorerToExtensionMessage): Promise<void> {
    switch (message.type) {
      case "ready":
        this.postState(this.store.state);
        this.postChanges();
        return;
      case "refresh":
        await commands.executeCommand(Commands.RefreshExplorer);
        return;
      case "openScript":
        await commands.executeCommand(Commands.ViewScriptDetails, {
          primaryKey: message.primaryKey,
        });
        return;
      case "downloadScript":
        await commands.executeCommand(Commands.DownloadScript, { primaryKey: message.primaryKey });
        return;
      case "downloadFolder":
        await commands.executeCommand(Commands.DownloadScriptFolder, { path: message.path });
        return;
      case "newScript":
        await commands.executeCommand(Commands.NewScript, { hierarchyId: message.hierarchyId });
        return;
      case "openExtraTable":
        await commands.executeCommand(Commands.ViewExtraTable, { name: message.name });
        return;
      case "openEndpoint":
        await commands.executeCommand(Commands.OpenEndpoint, { id: message.id });
        return;
      case "openChange":
        await commands.executeCommand(Commands.ShowChanges, { path: message.path });
        return;
      case "openChangedFile":
        await commands.executeCommand(Commands.OpenChangedFile, { path: message.path });
        return;
      case "discardChange":
        await commands.executeCommand(Commands.DiscardChanges, { path: message.path });
        return;
      case "uploadChange":
        await commands.executeCommand(Commands.UploadChange, { path: message.path });
        return;
      case "uploadAllChanges":
        await commands.executeCommand(Commands.UploadAllChanges);
        return;
    }
  }

  private postState(state: ExplorerState): void {
    const message: ExtensionToExplorerMessage = { type: "state", state };
    void this.view?.webview.postMessage(message);
  }

  private postChanges(): void {
    const scripts = this.changeTracker?.getChangedScripts() ?? [];
    const message: ChangedScriptsMessage = {
      type: "changedScripts",
      // Only the item's fields: the file's URI stays on the host.
      items: scripts.map(({ path, name, folder, linked }) => ({ path, name, folder, linked })),
    };
    if (this.view) {
      this.view.badge =
        scripts.length > 0
          ? {
              value: scripts.length,
              tooltip: `${scripts.length} changed ${scripts.length === 1 ? "script" : "scripts"}`,
            }
          : undefined;
    }
    void this.view?.webview.postMessage(message);
  }
}
