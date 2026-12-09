import {
  CancellationToken,
  Disposable,
  env,
  Event,
  EventEmitter,
  ProgressLocation,
  Uri,
  UriHandler,
  window,
} from "vscode";
import { v4 as uuid } from "uuid";
import { createHash, randomBytes } from "crypto";
import { parseToken } from "../shared/auth/session";
import type { Token } from "../shared/auth/session";

const CLIENT_ID = `1a5764a8090f136cc9d30f381626d5fa`;
const REDIRECT_URI = "https://ejfasting.github.io/superoffice-tools/";
const SIGN_IN_TIMEOUT_MS = 60_000;
const SIGN_IN_CANCELLED = "SignInCancelledError";

/** Thrown when the user cancels signing in, so callers can stay silent. */
export class SignInCancelledError extends Error {
  constructor() {
    super("Sign-in was cancelled.");
    this.name = SIGN_IN_CANCELLED;
  }
}

/**
 * Tells whether signing in failed because the user cancelled it. Checks the name rather than the
 * class, because errors that pass through VS Code's authentication API may lose their class.
 * @param error - The caught error.
 * @returns `true` when the user cancelled.
 */
export function isSignInCancelled(error: unknown): boolean {
  return error instanceof Error && error.name === SIGN_IN_CANCELLED;
}

/** Resolves or rejects the pending promise for one event. */
type EventAdapter<T, U> = (
  value: T,
  resolve: (value: U) => void,
  reject: (reason: Error) => void,
) => void | Promise<void>;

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
 */
export class AuthenticationService implements IAuthenticationService, Disposable {
  private _pendingStates: string[] = [];
  private _codeVerifiers = new Map<string, string>();
  private _codeExchangePromises = new Map<
    string,
    { promise: Promise<Token>; cancel: EventEmitter<void> }
  >();
  private _uriHandler = new UriEventHandler();
  private _disposable: Disposable;
  private _environment: string = "";

  constructor() {
    this._disposable = Disposable.from(window.registerUriHandler(this._uriHandler));
  }

  /**
   * Disposes the URI handler.
   */
  public dispose(): void {
    this._disposable.dispose();
  }

  public async login(environment: string): Promise<Token> {
    this._environment = environment;

    return await window.withProgress<Token>(
      {
        location: ProgressLocation.Notification,
        title: "Signing in to SuperOffice...",
        cancellable: true,
      },
      async (_, token) => {
        const nonce: string = uuid();
        const scopes = ["openid"];
        const codeVerifier = toBase64UrlEncoding(randomBytes(32));
        const codeChallenge = toBase64UrlEncoding(sha256(codeVerifier));
        const callbackUri = await env.asExternalUri(Uri.parse(REDIRECT_URI));
        const callbackQuery = new URLSearchParams(callbackUri.query);
        const state = callbackQuery.get("state") || nonce;

        this._pendingStates.push(state);
        this._codeVerifiers.set(state, codeVerifier);

        const searchParams = new URLSearchParams([
          ["response_type", "code"],
          ["client_id", CLIENT_ID],
          ["redirect_uri", REDIRECT_URI],
          ["state", state],
          ["scope", scopes.join(" ")],
          ["code_challenge_method", "S256"],
          ["code_challenge", codeChallenge],
        ]);

        const uri = Uri.parse(
          `https://${this._environment}.superoffice.com/login/common/oauth/authorize?${searchParams.toString()}`,
        );

        await env.openExternal(uri);

        let codeExchangePromise = this._codeExchangePromises.get(scopes.join(" "));
        if (!codeExchangePromise) {
          codeExchangePromise = promiseFromEvent(this._uriHandler.event, this.handleUri);
          this._codeExchangePromises.set(scopes.join(" "), codeExchangePromise);
        }

        try {
          return await Promise.race([
            codeExchangePromise.promise,
            new Promise<Token>((_, reject) =>
              setTimeout(
                () => reject(new Error("Sign-in timed out. Try signing in again.")),
                SIGN_IN_TIMEOUT_MS,
              ),
            ),
            cancellation(token),
          ]);
        } finally {
          this._pendingStates = this._pendingStates.filter((n) => n !== state);
          codeExchangePromise?.cancel.fire();
          this._codeExchangePromises.delete(scopes.join(" "));
        }
      },
    );
  }

  /**
   * Handles the redirect back to VS Code: checks the state and exchanges the code for a token.
   * @param uri - The redirect URI, with the code and state in its query.
   * @param resolve - Called with the token.
   * @param reject - Called when the redirect is not valid or the exchange fails.
   */
  private handleUri: EventAdapter<Uri, Token> = async (uri, resolve, reject) => {
    const query = new URLSearchParams(uri.query);
    const code = query.get("code");
    const state = query.get("state");

    if (!code || !state) {
      reject(new Error("SuperOffice returned no authorization code. Try signing in again."));
      return;
    }

    const codeVerifier = this._codeVerifiers.get(state);
    // Only accept redirects for a sign-in this extension started.
    if (!codeVerifier || !this._pendingStates.includes(state)) {
      reject(
        new Error("The sign-in response does not match a pending sign-in. Try signing in again."),
      );
      return;
    }

    const body = `client_id=${CLIENT_ID}&code=${code}&grant_type=authorization_code&redirect_uri=${REDIRECT_URI}&code_verifier=${codeVerifier}`;

    const response = await fetch(
      `https://${this._environment}.superoffice.com/login/common/oauth/tokens`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body,
      },
    );

    if (!response.ok) {
      const details = await response.text().catch(() => "");
      reject(
        new Error(
          `The token endpoint returned HTTP ${response.status}${details ? `: ${details}` : ""}.`,
        ),
      );
      return;
    }

    resolve(parseToken(await response.json()));
  };
}

function toBase64UrlEncoding(buffer: Buffer): string {
  return buffer.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

function sha256(buffer: string | Uint8Array): Buffer {
  return createHash("sha256").update(buffer).digest();
}

function cancellation(token: CancellationToken): Promise<never> {
  return promiseFromEvent<void, never>(token.onCancellationRequested, (_, __, reject) =>
    reject(new SignInCancelledError()),
  ).promise;
}

/**
 * Returns a promise that settles when the adapter resolves or rejects it for one of the events.
 * Based on https://github.com/estruyf/vscode-auth-sample/blob/main/src/util.ts.
 * @param event - The event to listen to.
 * @param adapter - Decides, for each event, whether to resolve or reject.
 * @returns The promise, and an emitter that rejects it when fired.
 */
function promiseFromEvent<T, U>(
  event: Event<T>,
  adapter: EventAdapter<T, U>,
): { promise: Promise<U>; cancel: EventEmitter<void> } {
  let subscription: Disposable | undefined;
  const cancel = new EventEmitter<void>();

  return {
    promise: new Promise<U>((resolve, reject) => {
      cancel.event(() => reject(new SignInCancelledError()));
      subscription = event((value: T) => {
        try {
          Promise.resolve(adapter(value, resolve, reject)).catch(reject);
        } catch (error) {
          reject(error);
        }
      });
    }).finally(() => subscription?.dispose()),
    cancel,
  };
}
