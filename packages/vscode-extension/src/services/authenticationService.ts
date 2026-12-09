import {
  CancellationToken,
  Disposable,
  env,
  EventEmitter,
  ProgressLocation,
  Uri,
  UriHandler,
  window,
} from "vscode";
import { v4 as uuid } from "uuid";
import { createHash, randomBytes } from "crypto";
import { readSignInRedirect, tokenRequestBody } from "../shared/auth/authorizationCode";
import { parseToken } from "../shared/auth/session";
import type { Token } from "../shared/auth/session";
import { SignInCancelledError } from "../shared/auth/signInCancelled";

const CLIENT_ID = `1a5764a8090f136cc9d30f381626d5fa`;
const REDIRECT_URI = "https://ejfasting.github.io/superoffice-tools/";
const SIGN_IN_TIMEOUT_MS = 60_000;

class UriEventHandler extends EventEmitter<Uri> implements UriHandler {
  public handleUri(uri: Uri): void {
    this.fire(uri);
  }
}

/** Runs the OAuth sign-in to SuperOffice. */
export interface IAuthenticationService {
  /**
   * Opens the SuperOffice sign-in page in the browser and waits for the redirect back to VS Code.
   * @param environment - The SuperOffice environment, `sod` or `online`.
   * @returns The token response.
   * @throws SignInCancelledError when the user cancels, or Error when sign-in fails or times out.
   */
  login(environment: string): Promise<Token>;
}

/**
 * Signs in to SuperOffice with OAuth 2.0 authorization code flow and PKCE. The browser redirects
 * to a GitHub Pages callback page, which hands the code back to VS Code through a URI handler.
 * Each sign-in has its own `state` and only accepts the redirect that carries it, so sign-ins
 * running at the same time, and unrelated links, do not interfere.
 */
export class AuthenticationService implements IAuthenticationService, Disposable {
  private readonly _uriHandler = new UriEventHandler();
  private readonly _disposable: Disposable;

  constructor() {
    this._disposable = Disposable.from(
      window.registerUriHandler(this._uriHandler),
      this._uriHandler,
    );
  }

  /**
   * Disposes the URI handler.
   */
  public dispose(): void {
    this._disposable.dispose();
  }

  public async login(environment: string): Promise<Token> {
    return await window.withProgress<Token>(
      {
        location: ProgressLocation.Notification,
        title: "Signing in to SuperOffice...",
        cancellable: true,
      },
      (_, cancellation) => this.signIn(environment, cancellation),
    );
  }

  /**
   * Opens the authorize page, waits for this sign-in's code and exchanges it for a token. The
   * timeout and Cancel stop every step, the token request included.
   * @param environment - The SuperOffice environment, `sod` or `online`.
   * @param cancellation - Cancelled when the user cancels the progress notification.
   * @returns The token response.
   */
  private async signIn(environment: string, cancellation: CancellationToken): Promise<Token> {
    const abort = new AbortController();
    const timer = setTimeout(
      () => abort.abort(new Error("Sign-in timed out. Try signing in again.")),
      SIGN_IN_TIMEOUT_MS,
    );
    const cancelled = cancellation.onCancellationRequested(() =>
      abort.abort(new SignInCancelledError()),
    );
    if (cancellation.isCancellationRequested) {
      abort.abort(new SignInCancelledError());
    }

    try {
      const state = uuid();
      const codeVerifier = toBase64UrlEncoding(randomBytes(32));
      // Listen before opening the browser, so a fast redirect is not missed. Awaiting both
      // together keeps the wait's rejection handled when opening the browser fails.
      const [code] = await Promise.all([
        this.waitForCode(state, abort.signal),
        env.openExternal(authorizeUri(environment, state, codeVerifier)),
      ]);
      return await requestToken(environment, code, codeVerifier, abort.signal);
    } finally {
      clearTimeout(timer);
      cancelled.dispose();
      // Stops the wait for the code when opening the browser failed; a no-op otherwise.
      abort.abort();
    }
  }

  /**
   * Waits for the redirect that carries this sign-in's `state`, ignoring every other link.
   * @param state - This sign-in's `state`.
   * @param signal - Rejects the wait with its reason when aborted.
   * @returns The authorization code.
   */
  private waitForCode(state: string, signal: AbortSignal): Promise<string> {
    let subscription: Disposable | undefined;

    return new Promise<string>((resolve, reject) => {
      if (signal.aborted) {
        reject(abortReason(signal));
        return;
      }
      signal.addEventListener("abort", () => reject(abortReason(signal)), { once: true });
      subscription = this._uriHandler.event((uri) => {
        const redirect = readSignInRedirect(uri.query, state);
        if (redirect.kind === "code") {
          resolve(redirect.code);
        } else if (redirect.kind === "failed") {
          reject(new Error(redirect.message));
        }
      });
    }).finally(() => subscription?.dispose());
  }
}

/**
 * Builds the URL of the SuperOffice authorize page for one sign-in.
 * @param environment - The SuperOffice environment, `sod` or `online`.
 * @param state - This sign-in's `state`.
 * @param codeVerifier - The PKCE code verifier; the page receives its SHA-256 challenge.
 * @returns The authorize page's URL.
 */
function authorizeUri(environment: string, state: string, codeVerifier: string): Uri {
  const searchParams = new URLSearchParams([
    ["response_type", "code"],
    ["client_id", CLIENT_ID],
    ["redirect_uri", REDIRECT_URI],
    ["state", state],
    ["scope", "openid"],
    ["code_challenge_method", "S256"],
    ["code_challenge", toBase64UrlEncoding(sha256(codeVerifier))],
  ]);
  return Uri.parse(
    `https://${environment}.superoffice.com/login/common/oauth/authorize?${searchParams.toString()}`,
  );
}

/**
 * Exchanges an authorization code for a token.
 * @param environment - The SuperOffice environment, `sod` or `online`.
 * @param code - The authorization code from the redirect.
 * @param codeVerifier - The PKCE code verifier this sign-in sent the challenge for.
 * @param signal - Aborts the request on timeout or Cancel.
 * @returns The token response.
 */
async function requestToken(
  environment: string,
  code: string,
  codeVerifier: string,
  signal: AbortSignal,
): Promise<Token> {
  const response = await fetch(`https://${environment}.superoffice.com/login/common/oauth/tokens`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: tokenRequestBody({ clientId: CLIENT_ID, code, redirectUri: REDIRECT_URI, codeVerifier }),
    signal,
  });

  if (!response.ok) {
    // The body only adds detail to the error below; without it the status code still explains.
    const details = await response.text().catch(() => "");
    throw new Error(
      `The token endpoint returned HTTP ${response.status}${details ? `: ${details}` : ""}.`,
    );
  }

  return parseToken(await response.json());
}

/**
 * Gives the error a sign-in was aborted with, so a timeout or Cancel keeps its own message.
 * @param signal - The aborted signal.
 * @returns The abort reason, or a cancellation when the reason is not an error.
 */
function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error ? signal.reason : new SignInCancelledError();
}

function toBase64UrlEncoding(buffer: Buffer): string {
  return buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

function sha256(buffer: string | Uint8Array): Buffer {
  return createHash("sha256").update(buffer).digest();
}
