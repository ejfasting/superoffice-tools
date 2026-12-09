import { commands, Disposable, Uri } from "vscode";
import { Commands } from "../contributes/commands";
import {
  DetailsContent,
  DetailsToExtensionMessage,
  ExtensionToDetailsMessage,
} from "../shared/webviewProtocol/messages";
import { WebviewTabs } from "./webviewTabs";
import type { OpenTab } from "./webviewTabs";

type DetailsTab = OpenTab<DetailsContent, ExtensionToDetailsMessage>;

/**
 * Opens script and extra table details in editor tabs, one tab per item.
 * Opening an item that already has a tab brings that tab to the front.
 */
export class DetailsPanels implements Disposable {
  private readonly tabs: WebviewTabs<
    DetailsContent,
    DetailsToExtensionMessage,
    ExtensionToDetailsMessage
  >;

  constructor(extensionUri: Uri) {
    this.tabs = new WebviewTabs(
      extensionUri,
      { viewType: "ejfasting.details", view: "details", documentTitle: "SuperOffice Details" },
      (tab, message) => handleMessage(tab, message),
    );
  }

  /**
   * Shows the details of a script or extra table.
   * @param content - What to show.
   */
  public show(content: DetailsContent): void {
    const key = panelKey(content);
    const existing = this.tabs.get(key);
    if (existing) {
      existing.state = content;
      existing.post({ type: "show", content });
      existing.panel.reveal();
      return;
    }
    const title = content.kind === "script" ? content.script.name : content.table.name;
    this.tabs.open(key, title, content);
  }

  /**
   * Closes every details tab, for example when the user signs out or switches tenant,
   * so no tab shows data from, or acts on, a session that is no longer current.
   */
  public closeAll(): void {
    this.tabs.closeAll();
  }

  public dispose(): void {
    this.tabs.dispose();
  }
}

async function handleMessage(tab: DetailsTab, message: DetailsToExtensionMessage): Promise<void> {
  switch (message.type) {
    case "ready":
      tab.post({ type: "show", content: tab.state });
      return;
    case "downloadScript":
      await commands.executeCommand(Commands.DownloadScript, { primaryKey: message.primaryKey });
      return;
  }
}

function panelKey(content: DetailsContent): string {
  return content.kind === "script"
    ? `script:${content.script.primaryKey}`
    : `extraTable:${content.table.name}`;
}
