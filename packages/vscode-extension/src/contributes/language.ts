import { join } from "node:path";
import { ExtensionContext, workspace } from "vscode";
import {
  LanguageClient,
  LanguageClientOptions,
  ServerOptions,
  TransportKind,
} from "vscode-languageclient/node";
import { DslLibraryFileSystemProvider } from "../providers/dslLibraryFileSystemProvider";

/** URI scheme of the read-only CRMScript built-ins definition file. */
const BUILTINS_SCHEME = "builtins";

/**
 * Registers the read-only file system that serves the CRMScript built-ins definition.
 * @param context - The extension context; the registration is disposed with it.
 * @returns Nothing; the registration is added to `context.subscriptions`.
 */
export function registerBuiltinsFileSystem(context: ExtensionContext): void {
  context.subscriptions.push(
    workspace.registerFileSystemProvider(BUILTINS_SCHEME, new DslLibraryFileSystemProvider(), {
      isReadonly: true,
      isCaseSensitive: false,
    }),
  );
}

/**
 * Starts the CRMScript language server and the client that talks to it.
 * @param context - The extension context, used to find the server module.
 * @returns The started client; stop it when the extension is deactivated.
 */
export async function startLanguageClient(context: ExtensionContext): Promise<LanguageClient> {
  const serverModule = context.asAbsolutePath(join("dist", "language", "main.mjs"));
  // --inspect=6009 lets VS Code attach a debugger to the server. Set DEBUG_BREAK to make the
  // server wait until a debugger is attached.
  const debugOptions = {
    execArgv: [
      "--nolazy",
      `--inspect${process.env.DEBUG_BREAK ? "-brk" : ""}=${process.env.DEBUG_SOCKET || "6009"}`,
    ],
  };

  const serverOptions: ServerOptions = {
    run: { module: serverModule, transport: TransportKind.ipc },
    debug: { module: serverModule, transport: TransportKind.ipc, options: debugOptions },
  };

  const clientOptions: LanguageClientOptions = {
    documentSelector: [
      { scheme: "file", language: "crmscript" },
      { scheme: "file", language: "crmscript-definition" },
      { scheme: BUILTINS_SCHEME, language: "crmscript" },
      { scheme: BUILTINS_SCHEME, language: "crmscript-definition" },
    ],
  };

  const client = new LanguageClient("crmscript", "CrmScript", serverOptions, clientOptions);
  await client.start();
  return client;
}
