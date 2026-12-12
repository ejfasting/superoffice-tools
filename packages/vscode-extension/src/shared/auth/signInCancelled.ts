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

/**
 * Gives the error a sign-in was aborted with, so a timeout or Cancel keeps its own message.
 * @param signal - The aborted signal.
 * @returns The abort reason, or a cancellation when the reason is not an error.
 */
export function abortReason(signal: AbortSignal): Error {
  return signal.reason instanceof Error ? signal.reason : new SignInCancelledError();
}

/**
 * Waits for a step of a sign-in, but stops waiting when the sign-in is aborted, so a step that
 * never settles cannot keep it pending past Cancel or the timeout.
 * @param step - The step's promise.
 * @param signal - The sign-in's abort signal.
 * @returns The step's result, or a rejection with the abort reason if the sign-in is aborted first.
 */
export function untilAborted<T>(step: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) {
    return Promise.reject(abortReason(signal));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(abortReason(signal));
    signal.addEventListener("abort", onAbort, { once: true });
    step.then(resolve, reject).finally(() => signal.removeEventListener("abort", onAbort));
  });
}
