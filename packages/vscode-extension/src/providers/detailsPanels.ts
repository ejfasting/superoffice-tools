import { commands, Disposable, Uri, ViewColumn, WebviewPanel, window } from "vscode";
import { Commands } from "../contributes/commands";
import {
  DetailsContent,
  DetailsToExtensionMessage,
  ExtensionToDetailsMessage,
} from "../shared/messages";
import { renderWebviewHtml, webviewOptions } from "./webviewAssets";

const DETAILS_VIEW_TYPE = "ejfasting.details";

interface OpenPanel {
  readonly panel: WebviewPanel;
  /** Latest content, re-sent whenever the webview reloads (it does when a hidden tab is shown again). */
  content: DetailsContent;
}

/**
 * Opens script and extra table details in editor tabs, one tab per item.
 * Opening an item that already has a tab brings that tab to the front.
 */
export class DetailsPanels implements Disposable {
  private readonly panels = new Map<string, OpenPanel>();

  constructor(private readonly extensionUri: Uri) {}

  /**
   * Shows the details of a script or extra table.
   * @param content - What to show.
   */
  public show(content: DetailsContent): void {
    const key = panelKey(content);
    const existing = this.panels.get(key);
    if (existing) {
      existing.content = content;
      this.post(existing);
      existing.panel.reveal();
      return;
    }

    const title = content.kind === "script" ? content.script.name : content.table.name;
    const panel = window.createWebviewPanel(DETAILS_VIEW_TYPE, title, ViewColumn.Active, {
      ...webviewOptions(this.extensionUri),
      enableFindWidget: true,
    });
    panel.iconPath = Uri.joinPath(this.extensionUri, "resources", "logo.svg");
    panel.webview.html = renderWebviewHtml(
      panel.webview,
      this.extensionUri,
      "details",
      "SuperOffice Details",
    );

    const open: OpenPanel = { panel, content };
    const messageListener = panel.webview.onDidReceiveMessage(
      (message: DetailsToExtensionMessage) => this.handleMessage(open, message),
    );
    panel.onDidDispose(() => {
      messageListener.dispose();
      this.panels.delete(key);
    });
    this.panels.set(key, open);
  }

  /**
   * Closes every details tab, for example when the user signs out or switches tenant,
   * so no tab shows data from, or acts on, a session that is no longer current.
   */
  public closeAll(): void {
    [...this.panels.values()].forEach((open) => open.panel.dispose());
    this.panels.clear();
  }

  public dispose(): void {
    this.closeAll();
  }

  private async handleMessage(open: OpenPanel, message: DetailsToExtensionMessage): Promise<void> {
    switch (message.type) {
      case "ready":
        this.post(open);
        return;
      case "downloadScript":
        await commands.executeCommand(Commands.DownloadScript, { primaryKey: message.primaryKey });
        return;
    }
  }

  private post(open: OpenPanel): void {
    const message: ExtensionToDetailsMessage = { type: "show", content: open.content };
    void open.panel.webview.postMessage(message);
  }
}

function panelKey(content: DetailsContent): string {
  return content.kind === "script"
    ? `script:${content.script.primaryKey}`
    : `extraTable:${content.table.name}`;
}
