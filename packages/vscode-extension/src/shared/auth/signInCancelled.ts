const SIGN_IN_CANCELLED = "SignInCancelledError";

/**
 * What VS Code throws when the user cancels its own "wants to sign in" consent dialog, before
 * the provider is asked to create a session.
 */
const CONSENT_DECLINED_MESSAGE = "User did not consent to login.";

/** The name of VS Code's `CancellationError`. */
const VSCODE_CANCELLED = "Canceled";

/** Thrown when the user cancels signing in, so callers can stay silent. */
export class SignInCancelledError extends Error {
  constructor() {
    super("Sign-in was cancelled.");
    this.name = SIGN_IN_CANCELLED;
  }
}

/**
 * Tells whether signing in failed because the user cancelled it: in our own sign-in flow, or in
 * VS Code's consent dialog. Checks names and messages rather than classes, because errors that
 * pass through VS Code's authentication API lose their class.
 * @param error - The caught error.
 * @returns `true` when the user cancelled.
 */
export function isSignInCancelled(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }
  return (
    error.name === SIGN_IN_CANCELLED ||
    error.name === VSCODE_CANCELLED ||
    error.message === CONSENT_DECLINED_MESSAGE
  );
}
