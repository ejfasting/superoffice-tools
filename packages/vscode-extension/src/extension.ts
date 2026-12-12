import { join } from "node:path";
import { ExtensionContext, LogOutputChannel, window } from "vscode";
import type { LanguageClient } from "vscode-languageclient/node";
import { registerAuthenticationProvider } from "./contributes/authentication";
import { registerCommands } from "./contributes/commands";
import { registerBuiltinsFileSystem, startLanguageClient } from "./contributes/language";
import { registerChangeTracking } from "./contributes/changeTracking";
import { registerViews } from "./contributes/views";
import { DetailsPanels } from "./providers/detailsPanels";
import { RequestPanels } from "./providers/requestPanels";
import type { SuperOfficeAuthenticationProvider } from "./providers/authenticationProvider";
import { ApiRequestService } from "./services/apiRequestService";
import { ApiSpecService } from "./services/apiSpecService";
import { AuthenticationService } from "./services/authenticationService";
import { ExplorerStore } from "./services/explorerStore";
import type { IExplorerStore } from "./services/explorerStore";
import { TextFileService } from "./services/textFileService";
import { FileSystemService } from "./services/fileSystemService";
import { HttpService } from "./services/httpService";
import { ScriptService } from "./services/scriptService";
import { summarizeCatalog } from "./shared/webapiTester/apiEndpoints";
import type { SuperOfficeAuthenticationSession } from "./shared/auth/session";
import { stringField } from "./shared/unknownValue";

/** Set by `activate`; `deactivate` stops it. VS Code calls both, so it cannot be passed along. */
let client: LanguageClient | undefined;

/**
 * Activates the extension: creates the services, commands, views and the language client.
 * @param context - The extension context; registrations are disposed with it.
 * @returns Resolves once the language client has started.
 */
export async function activate(context: ExtensionContext): Promise<void> {
  const publisher = publisherOf(context);

  const { log, textFiles, fileSystemService, authProvider } = createCoreServices(
    context,
    publisher,
  );
  const currentSession = (): SuperOfficeAuthenticationSession | undefined =>
    authProvider.getCurrentSession();
  const httpService = new HttpService(authProvider, currentSession);
  const changeTracker = await registerChangeTracking(context, textFiles, log);
  const scriptService = new ScriptService(
    httpService,
    fileSystemService,
    changeTracker,
    () => currentSession()?.contextIdentifier,
  );

  const apiSpecService = new ApiSpecService(context.asAbsolutePath(join("dist", "webapi-spec")));
  const explorerStore = new ExplorerStore(httpService, async () =>
    summarizeCatalog(await apiSpecService.catalog("rest")),
  );
  const detailsPanels = new DetailsPanels(context.extensionUri, {
    httpService,
    explorerStore,
    scriptService,
    currentWebApiUri: () => currentSession()?.webApiUri,
  });
  const apiRequestService = new ApiRequestService(authProvider, currentSession);
  const requestPanels = new RequestPanels(context.extensionUri, apiRequestService);
  context.subscriptions.push(explorerStore, detailsPanels, requestPanels);

  registerCommands(context, {
    authProviderId: publisher.toLowerCase(),
    scriptService,
    changeTracker,
    explorerStore,
    detailsPanels,
    apiSpecService,
    requestPanels,
    currentWebApiUri: () => currentSession()?.webApiUri,
  });
  registerViews(context, explorerStore, changeTracker);

  followSession(context, authProvider, explorerStore, [detailsPanels, requestPanels]);
  registerBuiltinsFileSystem(context);
  client = await startLanguageClient(context);
}

/** What the other services are built on: the log, file access and sign-in. */
interface CoreServices {
  readonly log: LogOutputChannel;
  readonly textFiles: TextFileService;
  readonly fileSystemService: FileSystemService;
  readonly authProvider: SuperOfficeAuthenticationProvider;
}

/**
 * Creates the "SuperOffice" log, the file services and the authentication provider.
 * @param context - The extension context; the registrations are disposed with it.
 * @param publisher - The extension's publisher, which names the authentication provider.
 * @returns The created services.
 */
function createCoreServices(context: ExtensionContext, publisher: string): CoreServices {
  const log = window.createOutputChannel("SuperOffice", { log: true });
  context.subscriptions.push(log);
  const textFiles = new TextFileService(log);
  const fileSystemService = new FileSystemService(textFiles, log);
  const authenticationService = new AuthenticationService();
  context.subscriptions.push(authenticationService);
  const authProvider = registerAuthenticationProvider(
    context,
    publisher,
    fileSystemService,
    authenticationService,
    log,
  );
  return { log, textFiles, fileSystemService, authProvider };
}

/**
 * Reloads the explorer for each new session, or clears it when signed out. Open tabs are closed,
 * since they show data from, or send to, the previous session. A session restored before the
 * listener existed fired no event, so it is loaded here.
 * @param context - The extension context; the listener is disposed with it.
 * @param authProvider - Tells when the session changes, and which session is current.
 * @param explorerStore - The explorer's data.
 * @param tabs - The details and request tabs.
 */
function followSession(
  context: ExtensionContext,
  authProvider: SuperOfficeAuthenticationProvider,
  explorerStore: IExplorerStore,
  tabs: readonly { closeAll(): void }[],
): void {
  const onSessionChanged = (): void => {
    tabs.forEach((panels) => panels.closeAll());
    if (!authProvider.getCurrentSession()) {
      explorerStore.clear();
      return;
    }
    void explorerStore.load();
  };
  context.subscriptions.push(authProvider.onDidChangeSessions(onSessionChanged));
  if (authProvider.getCurrentSession()) {
    onSessionChanged();
  }
}

/**
 * Stops the language server when the extension is deactivated.
 * @returns Resolves once the language client has stopped, or `undefined` when it was never started.
 */
export function deactivate(): Thenable<void> | undefined {
  return client?.stop();
}

/**
 * Reads the publisher from the extension's `package.json`; it names the authentication provider.
 * @param context - The extension context.
 * @returns The publisher.
 */
function publisherOf(context: ExtensionContext): string {
  const publisher = stringField(context.extension.packageJSON, "publisher");
  if (publisher === undefined) {
    throw new Error("The extension's package.json has no publisher.");
  }
  return publisher;
}
