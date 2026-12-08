/** The API VS Code injects into webviews. It may only be acquired once per page. */
interface VsCodeApi<TState> {
  postMessage(message: unknown): void;
  getState(): TState | undefined;
  setState(state: TState): void;
}

declare function acquireVsCodeApi<TState>(): VsCodeApi<TState>;

const api = acquireVsCodeApi<unknown>();

/**
 * Sends a message to the extension.
 * @param message - The message; must be JSON-serializable.
 */
export function postToExtension<T>(message: T): void {
  api.postMessage(message);
}

/**
 * Reads UI state saved with {@link saveUiState}. VS Code keeps it while the webview is hidden and reloaded.
 * @returns The saved state, or `undefined`.
 */
export function loadUiState<T>(): T | undefined {
  return api.getState() as T | undefined;
}

/**
 * Saves UI state (selected tab, filter, expanded folders) so it survives the webview being hidden.
 * @param state - The state; must be JSON-serializable.
 */
export function saveUiState<T>(state: T): void {
  api.setState(state);
}
