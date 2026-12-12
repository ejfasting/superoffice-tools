/** The authority of every link VS Code routes to this extension's URI handler. */
const EXTENSION_AUTHORITY = "ejfasting.superoffice-tools";

/**
 * Builds the link back to the editor that starts a sign-in, before VS Code turns it into an
 * external one with `env.asExternalUri`.
 * @param uriScheme - The editor's URI scheme, `env.uriScheme`, such as `vscode-insiders`.
 * @returns The callback link, such as `vscode-insiders://ejfasting.superoffice-tools/`.
 */
export function signInCallbackUri(uriScheme: string): string {
  return `${uriScheme}://${EXTENSION_AUTHORITY}/`;
}

/**
 * Builds a sign-in's OAuth `state`: the nonce, a dot, and the callback link in base64url. The
 * callback page reads the link from it and redirects there, so a sign-in started in Insiders,
 * VSCodium or vscode.dev returns there instead of to stable VS Code. Base64url keeps the `state`
 * intact although VS Code decodes the query before the URI handler reads it again; the nonce
 * makes each sign-in's `state` unique.
 * @param nonce - A random value for this sign-in, without dots.
 * @param callbackUri - The external callback link, as `env.asExternalUri` returned it.
 * @returns The `state` to send to the authorize endpoint.
 */
export function signInState(nonce: string, callbackUri: string): string {
  // `btoa` takes Latin-1; a serialized URI is ASCII, since its other characters are encoded.
  const encoded = btoa(callbackUri).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `${nonce}.${encoded}`;
}
