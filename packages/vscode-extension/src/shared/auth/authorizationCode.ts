/** A link that belongs to another sign-in, or to none: the sign-in keeps waiting. */
export interface RedirectIgnored {
  readonly kind: "ignored";
}

/** The redirect for this sign-in, with the code to exchange for a token. */
export interface RedirectWithCode {
  readonly kind: "code";
  readonly code: string;
}

/** The redirect for this sign-in, without a code: the sign-in failed. */
export interface RedirectFailed {
  readonly kind: "failed";
  readonly message: string;
}

/** What a link sent to the extension means for one pending sign-in. */
export type SignInRedirect = RedirectIgnored | RedirectWithCode | RedirectFailed;

/** What the token endpoint needs to exchange an authorization code (PKCE). */
export interface CodeExchange {
  readonly clientId: string;
  readonly code: string;
  readonly redirectUri: string;
  readonly codeVerifier: string;
}

/**
 * Reads a link sent to the extension during a sign-in. Only a link with this sign-in's `state`
 * concerns it; any other link, such as one for another sign-in or a stale browser tab, is ignored
 * so it cannot abort the sign-in.
 * @param query - The link's query string, without `?`.
 * @param expectedState - The `state` this sign-in sent to the authorize endpoint.
 * @returns Whether to ignore the link, exchange its code, or fail the sign-in.
 */
export function readSignInRedirect(query: string, expectedState: string): SignInRedirect {
  const params = new URLSearchParams(query);
  if (params.get("state") !== expectedState) {
    return { kind: "ignored" };
  }
  const code = params.get("code");
  if (!code) {
    return {
      kind: "failed",
      message: "SuperOffice returned no authorization code. Try signing in again.",
    };
  }
  return { kind: "code", code };
}

/**
 * Builds the form-encoded body of the token request, so a code with `+`, `&` or `=` arrives
 * intact.
 * @param exchange - The code and the PKCE values.
 * @returns The `application/x-www-form-urlencoded` body.
 */
export function tokenRequestBody(exchange: CodeExchange): string {
  return new URLSearchParams([
    ["client_id", exchange.clientId],
    ["code", exchange.code],
    ["grant_type", "authorization_code"],
    ["redirect_uri", exchange.redirectUri],
    ["code_verifier", exchange.codeVerifier],
  ]).toString();
}
