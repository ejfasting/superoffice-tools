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
import type { ExplorerState } from "../shared/explorer/explorerData";
import {
  ExplorerToExtensionMessage,
  ExtensionToExplorerMessage,
} from "../shared/webviewProtocol/messages";
import { renderWebviewHtml, webviewOptions } from "./webviewAssets";

/**
 * The SuperOffice explorer sidebar: a webview with Scripts, Extra Tables and API tabs.
 * It renders {@link ExplorerStore} state and turns user actions into extension commands.
 */
export class ExplorerViewProvider implements WebviewViewProvider, Disposable {
  private view: WebviewView | undefined;
  private readonly disposables: Disposable[] = [];

  constructor(
    private readonly extensionUri: Uri,
    private readonly store: IExplorerStore,
  ) {
    this.disposables.push(store.onDidChange((state) => this.postState(state)));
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
    }
  }

  private postState(state: ExplorerState): void {
    const message: ExtensionToExplorerMessage = { type: "state", state };
    void this.view?.webview.postMessage(message);
  }
}
