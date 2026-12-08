/**
 * The API VS Code injects into webviews (`postMessage`, `getState`, `setState`).
 * A page may only acquire it once, so every view imports it from here.
 */
export const vscode = acquireVsCodeApi();
