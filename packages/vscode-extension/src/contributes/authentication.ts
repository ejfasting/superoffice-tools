import { ExtensionContext } from "vscode";
import type { IAuthenticationService } from "../services/authenticationService";
import type { IFileSystemService } from "../services/fileSystemService";
import { SuperOfficeAuthenticationProvider } from "../providers/authenticationProvider";

/**
 * Registers the SuperOffice authentication provider with VS Code.
 * @param context - The extension context; the provider is disposed with it.
 * @param publisher - The extension's publisher. Lowercased it is the provider ID; as is, the provider's label.
 * @param fileSystemService - Reads and writes the workspace's `.suo` file.
 * @param authenticationService - Runs the OAuth sign-in.
 * @returns The provider.
 */
export function registerAuthenticationProvider(
  context: ExtensionContext,
  publisher: string,
  fileSystemService: IFileSystemService,
  authenticationService: IAuthenticationService,
): SuperOfficeAuthenticationProvider {
  const authProvider = new SuperOfficeAuthenticationProvider(
    context,
    fileSystemService,
    authenticationService,
    publisher,
  );
  context.subscriptions.push(authProvider);
  return authProvider;
}
