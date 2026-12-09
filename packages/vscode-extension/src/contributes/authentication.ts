import { ExtensionContext } from "vscode";
import type { Logger } from "../shared/logger";
import type { IAuthenticationService } from "../services/authenticationService";
import type { IFileSystemService } from "../services/fileSystemService";
import { SuperOfficeAuthenticationProvider } from "../providers/authenticationProvider";
import { SessionStore } from "../services/sessionStore";

/**
 * Registers the SuperOffice authentication provider with VS Code. Its sessions are kept in secret
 * storage under `<publisher>.sessions`.
 * @param context - The extension context; the provider is disposed with it.
 * @param publisher - The extension's publisher. Lowercased it is the provider ID; as is, the provider's label.
 * @param fileSystemService - Reads and writes the workspace's `.suo` file.
 * @param authenticationService - Runs the OAuth sign-in.
 * @param log - Records stored sessions that cannot be read or restored.
 * @returns The provider.
 */
export function registerAuthenticationProvider(
  context: ExtensionContext,
  publisher: string,
  fileSystemService: IFileSystemService,
  authenticationService: IAuthenticationService,
  log: Logger,
): SuperOfficeAuthenticationProvider {
  const providerId = publisher.toLowerCase();
  const sessionStore = new SessionStore(context.secrets, `${providerId}.sessions`, log);
  const authProvider = new SuperOfficeAuthenticationProvider(
    sessionStore,
    fileSystemService,
    authenticationService,
    publisher,
    log,
  );
  context.subscriptions.push(authProvider);
  return authProvider;
}
