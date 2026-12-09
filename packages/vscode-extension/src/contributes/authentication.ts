import { ExtensionContext } from "vscode";
import type { IAuthenticationService } from "../services/authenticationService";
import type { IFileSystemService } from "../services/fileSystemService";
import { SuperOfficeAuthenticationProvider } from "../providers/authenticationProvider";

/**
 * Registers the SuperOffice authentication provider with VS Code.
 * @param context - The extension context; the provider is disposed with it.
 * @param providerId - The authentication provider ID, the extension's publisher.
 * @param fileSystemService - Reads and writes the workspace's `.suo` file.
 * @param authenticationService - Runs the OAuth sign-in.
 * @returns The provider.
 */
export function registerAuthenticationProvider(
  context: ExtensionContext,
  providerId: string,
  fileSystemService: IFileSystemService,
  authenticationService: IAuthenticationService,
): SuperOfficeAuthenticationProvider {
  const authProvider = new SuperOfficeAuthenticationProvider(
    context,
    fileSystemService,
    authenticationService,
    providerId,
  );
  context.subscriptions.push(authProvider);
  return authProvider;
}
