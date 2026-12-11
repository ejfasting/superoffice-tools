import { authentication, commands, ExtensionContext, ProgressLocation, Uri, window } from "vscode";
import { DetailsPanels } from "../providers/detailsPanels";
import { RequestPanels } from "../providers/requestPanels";
import type { IApiSpecService } from "../services/apiSpecService";
import type { IExplorerStore } from "../services/explorerStore";
import { isSignInCancelled } from "../shared/auth/signInCancelled";
import type { IScmService } from "../services/scmService";
import type { DownloadResults, IScriptService } from "../services/scriptService";
import { SessionExpiredError } from "../shared/auth/sessionGuard";
import type { ScriptInfo } from "../shared/explorer/explorerData";
import { errorSentence } from "../shared/errors";
import { requestTabContent } from "../shared/webapiTester/requestTab";
import { isRecord, numberField, stringField } from "../shared/unknownValue";

export enum Commands {
  Authenticate = "ejfasting.authenticate",
  RefreshExplorer = "ejfasting.explorer.refresh",
  ViewScriptDetails = "ejfasting.script.viewDetails",
  DownloadScript = "ejfasting.script.download",
  DownloadScriptFolder = "ejfasting.script.downloadFolder",
  NewScript = "ejfasting.script.new",
  ViewExtraTable = "ejfasting.extraTable.viewDetails",
  OpenEndpoint = "ejfasting.api.openEndpoint",
  DiscardChanges = "ejfasting.scm.discardChanges",
  OpenFile = "ejfasting.scm.openFile",
}

/** Services the commands act on. */
export interface CommandDependencies {
  /** The SuperOffice authentication provider's ID. */
  readonly authProviderId: string;
  readonly scriptService: IScriptService;
  /** `undefined` when no folder is open; its commands are only offered in the source control view. */
  readonly scmService: IScmService | undefined;
  readonly explorerStore: IExplorerStore;
  readonly detailsPanels: DetailsPanels;
  readonly apiSpecService: IApiSpecService;
  readonly requestPanels: RequestPanels;
  /** The signed-in tenant's WebAPI address, or `undefined` when signed out. */
  readonly currentWebApiUri: () => string | undefined;
}

/** Handles one command; `arg` is whatever VS Code or the webview passed. */
type CommandHandler = (arg: unknown) => unknown;

/**
 * Registers the extension's commands.
 * Explorer commands take a plain object argument (`{ primaryKey }`, `{ path }`, `{ hierarchyId }`, `{ name }` or `{ id }`). The explorer
 * webview passes it when an item is clicked, and VS Code passes the item's `data-vscode-context` for
 * `webview/context` menu entries.
 * @param context - The extension context; registrations are disposed with it.
 * @param deps - The services the commands use.
 * @returns Nothing; the registrations are added to `context.subscriptions`.
 */
export function registerCommands(context: ExtensionContext, deps: CommandDependencies): void {
  // A record keyed by the enum, so a command without a handler does not compile.
  const handlers: Readonly<Record<Commands, CommandHandler>> = {
    [Commands.Authenticate]: () => signIn(deps.authProviderId),
    [Commands.RefreshExplorer]: () => deps.explorerStore.load(),
    [Commands.ViewScriptDetails]: (arg) => viewScriptDetails(deps, arg),
    [Commands.DownloadScript]: (arg) => downloadScript(deps, arg),
    [Commands.DownloadScriptFolder]: (arg) => downloadScriptFolder(deps, arg),
    [Commands.NewScript]: (arg) => newScript(deps, arg),
    [Commands.ViewExtraTable]: (arg) => viewExtraTable(deps, arg),
    [Commands.OpenEndpoint]: (arg) => openEndpoint(deps, arg),
    [Commands.DiscardChanges]: (arg) => discardChanges(deps.scmService, arg),
    [Commands.OpenFile]: (arg) => openFile(deps.scmService, arg),
  };
  for (const command of Object.values(Commands)) {
    context.subscriptions.push(commands.registerCommand(command, handlers[command]));
  }
}

async function signIn(authProviderId: string): Promise<void> {
  try {
    const session = await authentication.getSession(authProviderId, [], { createIfNone: true });
    window.showInformationMessage(`Signed in to ${session.account.label}.`);
  } catch (error) {
    if (isSignInCancelled(error)) {
      return;
    }
    window.showErrorMessage(`Could not sign in to SuperOffice: ${errorSentence(error)}`);
  }
}

function viewScriptDetails(deps: CommandDependencies, arg: unknown): void {
  const script = findScript(deps.explorerStore, arg);
  if (!script) {
    showScriptNotFound();
    return;
  }
  deps.detailsPanels.showScript(script);
}

function newScript(deps: CommandDependencies, arg: unknown): void {
  // Only the ID is taken from the menu; the folder itself comes from the loaded tree.
  const hierarchyId = numberField(arg, "hierarchyId");
  const folder = hierarchyId === undefined ? undefined : deps.explorerStore.findFolder(hierarchyId);
  if (folder?.hierarchyId === undefined) {
    showErrorWithAction("Script folder not found. Refresh the explorer and try again.", REFRESH);
    return;
  }
  deps.detailsPanels.newScript(folder.hierarchyId, folder.path);
}

async function downloadScript(deps: CommandDependencies, arg: unknown): Promise<void> {
  const script = findScript(deps.explorerStore, arg);
  if (!script) {
    showScriptNotFound();
    return;
  }
  try {
    await window.withProgress(
      { location: ProgressLocation.Notification, title: `Downloading ${script.name}...` },
      () => deps.scriptService.downloadScript(script),
    );
  } catch (error) {
    if (error instanceof SessionExpiredError) {
      return; // Signing out already told the user to sign in again.
    }
    window.showErrorMessage(`Failed to download ${script.name}: ${errorSentence(error)}`);
  }
}

async function downloadScriptFolder(deps: CommandDependencies, arg: unknown): Promise<void> {
  const path = stringField(arg, "path");
  if (path === undefined) {
    window.showErrorMessage("No script folder was given. Right-click a folder in the explorer.");
    return;
  }
  const scripts = deps.explorerStore.scriptsInFolder(path);
  if (scripts.length === 0) {
    window.showInformationMessage(`${path} has no scripts to download.`);
    return;
  }
  const results = await window.withProgress(
    {
      location: ProgressLocation.Notification,
      title: `Downloading scripts from ${path}`,
      cancellable: true,
    },
    (progress, token) =>
      deps.scriptService.downloadScripts(
        scripts,
        {
          report: ({ script, position, total, finished }) =>
            progress.report(
              finished
                ? { increment: 100 / total }
                : { message: `${position} of ${total}: ${script.name}` },
            ),
        },
        token,
      ),
  );
  showDownloadSummary(results, scripts.length);
}

/**
 * Tells the user how a folder download ended. A download that got every script needs no message,
 * since the progress notification already showed it.
 * @param results - The download's outcome.
 * @param total - How many scripts the folder had.
 */
function showDownloadSummary(results: DownloadResults, total: number): void {
  const count = `${results.downloadedCount} of ${total} scripts`;
  const { errors } = results;
  const failed = errors.length > 0 ? ` ${errors.length} failed: ${errors.join("; ")}` : "";
  const outcome = results.cancelled ? `Download cancelled after ${count}.` : `Downloaded ${count}.`;
  if (failed) {
    window.showWarningMessage(`${outcome}${failed}`);
  } else if (results.cancelled) {
    window.showInformationMessage(outcome);
  }
}

function viewExtraTable(deps: CommandDependencies, arg: unknown): void {
  const name = stringField(arg, "name");
  const table = name === undefined ? undefined : deps.explorerStore.findExtraTable(name);
  if (!table) {
    showErrorWithAction("Extra table not found. Refresh the explorer and try again.", REFRESH);
    return;
  }
  deps.detailsPanels.showExtraTable(table);
}

async function openEndpoint(deps: CommandDependencies, arg: unknown): Promise<void> {
  const id = stringField(arg, "id");
  try {
    const found =
      id === undefined ? undefined : await deps.apiSpecService.findOperation("rest", id);
    if (!found) {
      showErrorWithAction("Endpoint not found. Refresh the explorer and try again.", REFRESH);
      return;
    }
    const schemas = await deps.apiSpecService.bodySchemas("rest");
    // Read the session only after the awaits: a sign-out or tenant switch during the reads
    // has closed every request tab, and this tab must not reopen for the old tenant.
    const webApiUri = deps.currentWebApiUri();
    if (webApiUri === undefined) {
      showErrorWithAction("Sign in to SuperOffice to send requests.", SIGN_IN);
      return;
    }
    deps.requestPanels.show(requestTabContent(found.catalog, found.operation, schemas, webApiUri));
  } catch (error) {
    window.showErrorMessage(`Could not open the endpoint: ${errorSentence(error)}`);
  }
}

async function discardChanges(scmService: IScmService | undefined, arg: unknown): Promise<void> {
  const resourceUri = resourceUriOf(arg);
  if (!resourceUri) {
    return;
  }
  const filename = resourceUri.path.split("/").pop() ?? resourceUri.path;
  const confirmed = await window.showWarningMessage(
    `Discard changes to ${filename}? This will restore the version last downloaded from SuperOffice (might not be latest!).`,
    { modal: true },
    "Discard",
  );
  if (confirmed !== "Discard") {
    return;
  }
  try {
    await scmService?.discardChanges(resourceUri);
  } catch (error) {
    window.showErrorMessage(`Could not discard changes to ${filename}: ${errorSentence(error)}`);
  }
}

async function openFile(scmService: IScmService | undefined, arg: unknown): Promise<void> {
  const resourceUri = resourceUriOf(arg);
  if (!resourceUri) {
    return;
  }
  try {
    await scmService?.openFile(resourceUri);
  } catch (error) {
    window.showErrorMessage(`Could not open ${resourceUri.path}: ${errorSentence(error)}`);
  }
}

function findScript(store: IExplorerStore, arg: unknown): ScriptInfo | undefined {
  const primaryKey = numberField(arg, "primaryKey");
  return primaryKey === undefined ? undefined : store.findScript(primaryKey);
}

function showScriptNotFound(): void {
  showErrorWithAction("Script not found. Refresh the explorer and try again.", REFRESH);
}

/** A button on a notification, and the command it runs. */
interface NotificationAction {
  readonly label: string;
  readonly command: Commands;
}

const REFRESH: NotificationAction = { label: "Refresh", command: Commands.RefreshExplorer };
const SIGN_IN: NotificationAction = { label: "Sign in", command: Commands.Authenticate };

/**
 * Tells the user their session has expired, with a Sign in button.
 * @param message - The message; it already says to sign in again.
 */
export function showSessionExpired(message: string): void {
  // Not awaited: a notification left open must not keep the sign-out waiting.
  void window
    .showInformationMessage(message, SIGN_IN.label)
    .then((choice) => runAction(choice, SIGN_IN));
}

/**
 * Shows an error with one button that does what the message suggests.
 * @param message - The error; it already says what to do.
 * @param action - The button.
 */
function showErrorWithAction(message: string, action: NotificationAction): void {
  // Not awaited: a notification left open must not keep the command running.
  void window.showErrorMessage(message, action.label).then((choice) => runAction(choice, action));
}

/**
 * Runs a notification's command when its button was clicked.
 * @param choice - The clicked button's label, or `undefined` when the notification was closed.
 * @param action - The button.
 */
function runAction(choice: string | undefined, action: NotificationAction): void {
  if (choice === action.label) {
    void commands.executeCommand(action.command);
  }
}

/**
 * Reads the file of a Source Control resource, the argument VS Code passes to SCM commands.
 * @param arg - The command argument.
 * @returns The resource's file, or `undefined` when the argument is not a resource.
 */
function resourceUriOf(arg: unknown): Uri | undefined {
  return isRecord(arg) && arg.resourceUri instanceof Uri ? arg.resourceUri : undefined;
}
