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
import { ExplorerStore } from "../services/explorerStore";
import type { ExplorerState } from "../shared/explorerData";
import {
  ExplorerToExtensionMessage,
  ExtensionToExplorerMessage,
  isMessage,
} from "../shared/messages";
import { renderWebviewHtml, webviewOptions } from "./webviewAssets";

/**
 * The SuperOffice explorer sidebar: a webview with Scripts and Extra Tables tabs.
 * It renders {@link ExplorerStore} state and turns user actions into extension commands.
 */
export class ExplorerViewProvider implements WebviewViewProvider, Disposable {
  private view: WebviewView | undefined;
  private readonly disposables: Disposable[] = [];

  constructor(
    private readonly extensionUri: Uri,
    private readonly store: ExplorerStore,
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

    const messageListener = webviewView.webview.onDidReceiveMessage((message: unknown) =>
      this.handleMessage(message),
    );
    webviewView.onDidDispose(() => {
      messageListener.dispose();
      this.view = undefined;
    });
  }

  public dispose(): void {
    this.disposables.forEach((disposable) => disposable.dispose());
  }

  private async handleMessage(message: unknown): Promise<void> {
    if (!isMessage(message)) {
      return;
    }
    const typed = message as ExplorerToExtensionMessage;
    switch (typed.type) {
      case "ready":
        this.postState(this.store.state);
        return;
      case "refresh":
        await commands.executeCommand(Commands.RefreshExplorer);
        return;
      case "openScript":
        await commands.executeCommand(Commands.ViewScriptDetails, {
          primaryKey: typed.primaryKey,
        });
        return;
      case "downloadScript":
        await commands.executeCommand(Commands.DownloadScript, { primaryKey: typed.primaryKey });
        return;
      case "downloadFolder":
        await commands.executeCommand(Commands.DownloadScriptFolder, { path: typed.path });
        return;
      case "openExtraTable":
        await commands.executeCommand(Commands.ViewExtraTable, { name: typed.name });
        return;
    }
  }

  private postState(state: ExplorerState): void {
    const message: ExtensionToExplorerMessage = { type: "state", state };
    void this.view?.webview.postMessage(message);
  }
}
