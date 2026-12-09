/**
 * Gives the message of a caught error.
 * @param error - The caught value; anything can be thrown.
 * @returns The error's message, or the value as text when it is not an `Error`.
 */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Gives the message of a caught error as a sentence, for text shown to the user. Messages from
 * libraries often lack the final period, for example "fetch failed".
 * @param error - The caught value; anything can be thrown.
 * @returns The message, ending with `.`, `!` or `?`.
 */
export function errorSentence(error: unknown): string {
  const message = errorMessage(error).trim();
  return /[.!?]$/.test(message) ? message : `${message}.`;
}
