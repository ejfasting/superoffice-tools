/**
 * Gives the message of a caught error.
 * @param error - The caught value; anything can be thrown.
 * @returns The error's message, or the value as text when it is not an `Error`.
 */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
