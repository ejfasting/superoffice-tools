import { ExtensionContext } from "vscode";
import { registerCommands } from "./contributes/commands";
import { registerAuthenticationProvider } from "./contributes/authenticationProvider";
import { FileSystemService } from "./services/fileSystemService";
import { FileSystemHandler } from "./handlers/fileSystemHandler";
import { getPackagePublisher } from "./utils";
import { AuthenticationService } from "./services/authenticationService";
import { HttpService } from "./services/httpService";
import { registerViews } from "./contributes/views";
import { WebApi } from "@superoffice/webapi";
import { SuperOfficeAuthenticationSession } from "./providers/authenticationProvider.types";
import { ScriptService } from "./services/scriptService";
import { registerSourceControl } from "./contributes/sourceControl";
import {
  LanguageClient,
  LanguageClientOptions,
  ServerOptions,
  TransportKind,
} from "vscode-languageclient/node";
import * as path from "node:path";
import { DslLibraryFileSystemProvider } from "./providers/dslLibraryFileSystemProvider";
import { ExplorerStore } from "./services/explorerStore";
import { DetailsPanels } from "./providers/detailsPanels";
import { RequestPanels } from "./providers/requestPanels";
import { ApiRequestService } from "./services/apiRequestService";
import { ApiSpecService } from "./services/apiSpecService";
import { summarizeCatalog } from "./shared/apiEndpoints";

export let packagePublisher: string = "";
export let webApi: WebApi | null = null;
let client: LanguageClient;

/**
 * Activates the extension: sets up services, commands, views and the language client.
 * @param context - The extension context; registrations are disposed with it.
 * @returns Resolves once the language client has started.
 */
export async function activate(context: ExtensionContext): Promise<void> {
  packagePublisher = getPackagePublisher(context);

  const { authProvider, httpService, scriptService, scmService } = await setupServices(context);

  const apiSpecService = new ApiSpecService(
    context.asAbsolutePath(path.join("dist", "webapi-spec")),
  );
  const explorerStore = new ExplorerStore(httpService, async () =>
    summarizeCatalog(await apiSpecService.catalog("rest")),
  );
  const detailsPanels = new DetailsPanels(context.extensionUri);
  const apiRequestService = new ApiRequestService(authProvider, () =>
    authProvider.getCurrentSession(),
  );
  const requestPanels = new RequestPanels(context.extensionUri, apiRequestService);
  context.subscriptions.push(explorerStore, detailsPanels, requestPanels);

  registerCommands(context, {
    scriptService,
    scmService,
    explorerStore,
    detailsPanels,
    apiSpecService,
    requestPanels,
    currentWebApiUri: () => authProvider.getCurrentSession()?.webApiUri,
  });
  registerViews(context, explorerStore);

  /**
   * Called whenever the authentication session changes. Sets up a new WebApi instance for the
   * current session, then reloads the explorer data, or clears it when signed out.
   * Details and request tabs are closed, since they show data from, or send to, the previous session.
   * Registered before any await, so a session restored during activation is not missed.
   */
  const onSessionChanged = (): void => {
    webApi = null; // Clear cached WebApi instance on session change
    detailsPanels.closeAll();
    requestPanels.closeAll();
    const currentSession = authProvider.getCurrentSession();
    if (!currentSession) {
      explorerStore.clear();
      return;
    }
    webApi = setupWebApi(currentSession);
    void explorerStore.load();
  };
  context.subscriptions.push(authProvider.onDidChangeSessions(onSessionChanged));
  if (authProvider.getCurrentSession()) {
    onSessionChanged();
  }

  DslLibraryFileSystemProvider.register(context);
  client = await startLanguageClient(context);
}

/**
 * This function is called when the extension is deactivated.
 * It stops the language client if it exists, allowing for graceful shutdown of the language server and cleanup of resources.
 * @returns Resolves once the language client has stopped, or `undefined` when it was never started.
 */
export function deactivate(): Thenable<void> | undefined {
  if (client) {
    return client.stop();
  }
  return undefined;
}
/**
 * Sets up the WebApi instance using the current authentication session. This is called whenever the authentication session changes to ensure we have a valid token for API calls.
 */
function setupWebApi(session: SuperOfficeAuthenticationSession): WebApi {
  const webApi = new WebApi(session.webApiUri);
  webApi.authenticateWithToken(session.accessToken);
  return webApi;
}

/**
 * Initializes the various services used by the extension, such as file system, authentication, HTTP, script management, and source control. This is called during extension activation to set up the necessary infrastructure for the extension's functionality.
 */
async function setupServices(context: ExtensionContext) {
  const fileSystemHandler = new FileSystemHandler();
  const fileSystemService = new FileSystemService(fileSystemHandler);
  const authenticationService = new AuthenticationService();
  const authProvider = registerAuthenticationProvider(
    context,
    fileSystemService,
    authenticationService,
  );
  const httpService = new HttpService(authProvider);
  const scmService = await registerSourceControl(context, fileSystemHandler);
  const scriptService = new ScriptService(httpService, fileSystemService, scmService);
  return {
    authProvider,
    httpService,
    scriptService,
    scmService,
  };
}

/**
 * Starts language client and server
 */
async function startLanguageClient(context: ExtensionContext): Promise<LanguageClient> {
  const serverModule = context.asAbsolutePath(path.join("dist", "language", "main.mjs"));
  // The debug options for the server
  // --inspect=6009: runs the server in Node's Inspector mode so VS Code can attach to the server for debugging.
  // By setting `process.env.DEBUG_BREAK` to a truthy value, the language server will wait until a debugger is attached.
  const debugOptions = {
    execArgv: [
      "--nolazy",
      `--inspect${process.env.DEBUG_BREAK ? "-brk" : ""}=${process.env.DEBUG_SOCKET || "6009"}`,
    ],
  };

  // If the extension is launched in debug mode then the debug server options are used
  // Otherwise the run options are used
  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.ipc },
    debug: { module: serverModule, transport: TransportKind.ipc, options: debugOptions },
  };

  // Options to control the language client
  const clientOptions: LanguageClientOptions = {
    documentSelector: [
      { scheme: "file", language: "crmscript" },
      { scheme: "file", language: "crmscript-definition" },
      { scheme: "builtins", language: "crmscript" },
      { scheme: "builtins", language: "crmscript-definition" },
    ],
  };

  // Create the language client and start the client.
  const client = new LanguageClient("crmscript", "CrmScript", serverOptions, clientOptions);

  // Start the client. This will also launch the server
  await client.start();
  return client;
}
