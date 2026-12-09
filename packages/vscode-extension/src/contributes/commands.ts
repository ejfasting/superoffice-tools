import {
  authentication,
  commands,
  Disposable,
  ExtensionContext,
  ProgressLocation,
  SourceControlResourceState,
  window,
} from "vscode";
import { packagePublisher } from "../extension";
import { SuperOfficeAuthenticationSession } from "../providers/authenticationProvider.types";
import { DetailsPanels } from "../providers/detailsPanels";
import { RequestPanels } from "../providers/requestPanels";
import { ApiSpecService } from "../services/apiSpecService";
import { ExplorerStore } from "../services/explorerStore";
import { ScriptService } from "../services/scriptService";
import { SessionExpiredError } from "../services/sessionGuard";
import { IScmService } from "../services/scmService";
import type { ScriptInfo } from "../shared/explorerData";
import { scriptsInFolder } from "../shared/scriptTree";
import { errorMessage } from "../shared/errors";
import { requestTabContent } from "../shared/requestTab";

export enum Commands {
  Authenticate = "ejfasting.authenticate",
  RefreshExplorer = "ejfasting.explorer.refresh",
  ViewScriptDetails = "ejfasting.script.viewDetails",
  DownloadScript = "ejfasting.script.download",
  DownloadScriptFolder = "ejfasting.script.downloadFolder",
  ViewExtraTable = "ejfasting.extraTable.viewDetails",
  OpenEndpoint = "ejfasting.api.openEndpoint",
  DiscardChanges = "ejfasting.scm.discardChanges",
  OpenFile = "ejfasting.scm.openFile",
}

/** Services the commands act on. */
export interface CommandDependencies {
  readonly scriptService: ScriptService;
  readonly scmService: IScmService;
  readonly explorerStore: ExplorerStore;
  readonly detailsPanels: DetailsPanels;
  readonly apiSpecService: ApiSpecService;
  readonly requestPanels: RequestPanels;
  /** The signed-in tenant's WebAPI address, or `undefined` when signed out. */
  readonly currentWebApiUri: () => string | undefined;
}

/**
 * Registers the extension's commands.
 * Explorer commands take a plain object argument (`{ primaryKey }`, `{ path }`, `{ name }` or `{ id }`). The explorer
 * webview passes it when an item is clicked, and VS Code passes the item's `data-vscode-context` for
 * `webview/context` menu entries.
 * @param context - The extension context; registrations are disposed with it.
 * @param deps - The services the commands use.
 * @returns Nothing; the registrations are added to `context.subscriptions`.
 */
export function registerCommands(context: ExtensionContext, deps: CommandDependencies): void {
  const { scriptService, scmService, explorerStore, detailsPanels } = deps;
  const { apiSpecService, requestPanels, currentWebApiUri } = deps;

  const register = (command: Commands, handler: (arg: unknown) => unknown): Disposable =>
    commands.registerCommand(command, handler);

  context.subscriptions.push(
    register(Commands.Authenticate, async () => {
      const session = (await authentication.getSession(`${packagePublisher.toLowerCase()}`, [], {
        createIfNone: true,
      })) as SuperOfficeAuthenticationSession;
      window.showInformationMessage(`Authenticated as ${session?.account.label}`);
    }),

    register(Commands.RefreshExplorer, () => explorerStore.load()),

    register(Commands.ViewScriptDetails, (arg) => {
      const script = findScript(explorerStore, arg);
      if (!script) {
        showScriptNotFound();
        return;
      }
      detailsPanels.show({ kind: "script", script });
    }),

    register(Commands.DownloadScript, async (arg) => {
      const script = findScript(explorerStore, arg);
      if (!script) {
        showScriptNotFound();
        return;
      }
      try {
        await window.withProgress(
          { location: ProgressLocation.Notification, title: `Downloading ${script.name}...` },
          () => scriptService.downloadScript(script),
        );
      } catch (error) {
        if (error instanceof SessionExpiredError) {
          return; // Signing out already told the user to sign in again.
        }
        window.showErrorMessage(`Failed to download ${script.name}: ${errorMessage(error)}`);
      }
    }),

    register(Commands.DownloadScriptFolder, async (arg) => {
      const path = stringProperty(arg, "path");
      if (path === undefined) {
        window.showErrorMessage("No script folder provided.");
        return;
      }
      const scripts = scriptsInFolder(explorerStore.allScripts(), path);
      const results = await window.withProgress(
        {
          location: ProgressLocation.Notification,
          title: `Downloading ${scripts.length} scripts from ${path}...`,
        },
        () => scriptService.downloadScripts(scripts),
      );
      const summary = `Downloaded ${results.downloadedCount} of ${scripts.length} scripts from ${path}.`;
      if (results.errors.length > 0) {
        window.showWarningMessage(
          `${summary} ${results.errors.length} failed: ${results.errors.join("; ")}`,
        );
      } else {
        window.showInformationMessage(summary);
      }
    }),

    register(Commands.ViewExtraTable, (arg) => {
      const name = stringProperty(arg, "name");
      const table = name === undefined ? undefined : explorerStore.findExtraTable(name);
      if (!table) {
        window.showErrorMessage("Extra table not found. Try refreshing the explorer.");
        return;
      }
      detailsPanels.show({ kind: "extraTable", table });
    }),

    register(Commands.OpenEndpoint, async (arg) => {
      const id = stringProperty(arg, "id");
      try {
        const found = id === undefined ? undefined : await apiSpecService.findOperation("rest", id);
        if (!found) {
          window.showErrorMessage("Endpoint not found.");
          return;
        }
        const schemas = await apiSpecService.bodySchemas("rest");
        // Read the session only after the awaits: a sign-out or tenant switch during the reads
        // has closed every request tab, and this tab must not reopen for the old tenant.
        const webApiUri = currentWebApiUri();
        if (webApiUri === undefined) {
          window.showErrorMessage("Sign in to SuperOffice to send requests.");
          return;
        }
        requestPanels.show(requestTabContent(found.catalog, found.operation, schemas, webApiUri));
      } catch (error) {
        window.showErrorMessage(`Could not open the endpoint: ${errorMessage(error)}`);
      }
    }),

    register(Commands.DiscardChanges, async (arg) => {
      const resource = arg as SourceControlResourceState;
      const filename = resource.resourceUri.path.split("/").pop() ?? resource.resourceUri.path;
      const confirmed = await window.showWarningMessage(
        `Discard changes to ${filename}? This will restore the version last downloaded from SuperOffice (might not be latest!).`,
        { modal: true },
        "Discard",
      );

      if (confirmed !== "Discard") {
        return;
      }

      await scmService.discardChanges(resource.resourceUri);
    }),

    register(Commands.OpenFile, async (arg) => {
      await scmService.openFile((arg as SourceControlResourceState).resourceUri);
    }),
  );
}

function findScript(store: ExplorerStore, arg: unknown): ScriptInfo | undefined {
  const primaryKey = numberProperty(arg, "primaryKey");
  return primaryKey === undefined ? undefined : store.findScript(primaryKey);
}

function showScriptNotFound(): void {
  window.showErrorMessage("Script not found. Try refreshing the explorer.");
}

function numberProperty(arg: unknown, key: string): number | undefined {
  const value =
    typeof arg === "object" && arg !== null ? (arg as Record<string, unknown>)[key] : undefined;
  return typeof value === "number" ? value : undefined;
}

function stringProperty(arg: unknown, key: string): string | undefined {
  const value =
    typeof arg === "object" && arg !== null ? (arg as Record<string, unknown>)[key] : undefined;
  return typeof value === "string" ? value : undefined;
}
