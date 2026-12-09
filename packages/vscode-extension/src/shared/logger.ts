/**
 * What code needs from the extension's log. The "SuperOffice" `LogOutputChannel` created in
 * `extension.ts` provides it; tests fake it. Log only what the user does not see otherwise, and
 * never tokens, sessions or response bodies.
 */
export interface Logger {
  /**
   * Logs a failure that was ignored on purpose or replaced by a default.
   * @param message - What failed and what happens instead, as a full sentence.
   * @param args - Extra values to show after the message.
   */
  warn(message: string, ...args: unknown[]): void;

  /**
   * Logs a failure that stopped an operation without telling the user.
   * @param error - The error, or a sentence describing it.
   * @param args - Extra values to show after the error.
   */
  error(error: string | Error, ...args: unknown[]): void;
}
