import { commands, Disposable, Uri } from "vscode";
import { Commands } from "../contributes/commands";
import type { ExtraTable, ScriptInfo } from "../shared/explorer/explorerData";
import type {
  DetailsToExtensionMessage,
  ExtensionToDetailsMessage,
  ExtraTableContent,
} from "../shared/webviewProtocol/messages";
import { ScriptFormTab } from "./scriptFormTab";
import type { ScriptFormDependencies, ScriptFormTarget } from "./scriptFormTab";
import { WebviewTabs } from "./webviewTabs";
import type { OpenTab } from "./webviewTabs";

/** A details tab's state: a script form, or the extra table it shows. */
type DetailsTabState = ScriptFormTab | ExtraTableContent;

type DetailsTab = OpenTab<DetailsTabState, ExtensionToDetailsMessage>;

/**
 * Opens scripts and extra tables in editor tabs, one tab per item, and new scripts in tabs of
 * their own. Opening an item that already has a tab brings that tab to the front.
 */
export class DetailsPanels implements Disposable {
  private readonly tabs: WebviewTabs<
    DetailsTabState,
    DetailsToExtensionMessage,
    ExtensionToDetailsMessage
  >;
  /** Numbers the tabs of new scripts, which have no primary key to use as their key. */
  private newScriptCount = 0;

  /**
   * @param extensionUri - The extension's root URI.
   * @param scriptForms - The services the script forms use.
   */
  constructor(
    extensionUri: Uri,
    private readonly scriptForms: ScriptFormDependencies,
  ) {
    this.tabs = new WebviewTabs(
      extensionUri,
      { viewType: "ejfasting.details", view: "details", documentTitle: "SuperOffice Details" },
      (tab, message) => handleMessage(tab, message),
    );
  }

  /**
   * Shows a saved script in a form. A tab already open for it is only brought to the front, so
   * its unsaved edits stay.
   * @param script - The script, as the explorer lists it.
   */
  public showScript(script: ScriptInfo): void {
    const key = scriptKey(script.primaryKey);
    const existing = this.tabs.get(key);
    if (existing) {
      existing.panel.reveal();
      return;
    }
    this.openScriptForm(key, script.name, {
      primaryKey: script.primaryKey,
      hierarchyId: script.hierarchyId,
      folderPath: script.path,
    });
  }

  /**
   * Opens a form for a new script in a folder.
   * @param hierarchyId - The folder's ID.
   * @param folderPath - The folder's path, for example `#Scripts/Customer`.
   */
  public newScript(hierarchyId: number, folderPath: string): void {
    const key = `newScript:${++this.newScriptCount}`;
    this.openScriptForm(key, "New script", { primaryKey: undefined, hierarchyId, folderPath });
  }

  /**
   * Shows an extra table's fields.
   * @param table - The table.
   */
  public showExtraTable(table: ExtraTable): void {
    const key = `extraTable:${table.name}`;
    const content: ExtraTableContent = { kind: "extraTable", table };
    const existing = this.tabs.get(key);
    if (existing) {
      existing.state = content;
      existing.post({ type: "show", content });
      existing.panel.reveal();
      return;
    }
    this.tabs.open(key, table.name, content);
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

  /**
   * Opens a tab with a script form and starts loading it.
   * @param key - The tab's key.
   * @param title - The tab's title.
   * @param target - The script, or the folder of a new one.
   */
  private openScriptForm(key: string, title: string, target: ScriptFormTarget): void {
    // The form is the tab's state, so it exists before the tab does. Its view reaches the tab
    // through this variable, which is set before the form first shows anything.
    let tab: DetailsTab | undefined;
    const form = new ScriptFormTab(target, this.scriptForms, {
      show: (content) => tab?.post({ type: "show", content }),
      isClosed: () => tab?.closed ?? true,
      setTitle: (newTitle) => {
        if (tab) {
          tab.panel.title = newTitle;
        }
      },
      rekey: (primaryKey) => {
        if (tab) {
          this.tabs.rekey(tab, scriptKey(primaryKey));
        }
      },
    });
    tab = this.tabs.open(key, title, form);
    void form.load();
  }
}

/**
 * Handles a message from a details tab.
 * @param tab - The tab that sent it.
 * @param message - The message.
 * @returns Resolves once the message is handled.
 */
async function handleMessage(tab: DetailsTab, message: DetailsToExtensionMessage): Promise<void> {
  const { state } = tab;
  switch (message.type) {
    case "ready":
      tab.post({
        type: "show",
        content: state instanceof ScriptFormTab ? state.content() : state,
      });
      return;
    case "downloadScript":
      await commands.executeCommand(Commands.DownloadScript, { primaryKey: message.primaryKey });
      return;
    case "reloadScript":
      if (state instanceof ScriptFormTab) {
        await state.load();
      }
      return;
    case "saveScript":
      if (state instanceof ScriptFormTab) {
        await state.save(message.values);
      }
      return;
  }
}

function scriptKey(primaryKey: number): string {
  return `script:${primaryKey}`;
}
