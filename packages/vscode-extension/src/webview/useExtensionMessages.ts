import { useEffect, useRef } from "react";
import { vscode } from "./vscodeApi";

/**
 * Listens for messages from the extension and tells the extension, once, that the webview is ready,
 * so it sends the current data. The extension sends it again whenever the webview reloads.
 * @param onMessage - Called with each message from the extension. Need not be stable.
 * @returns Nothing; the listener is removed when the component unmounts.
 */
export function useExtensionMessages<T extends { readonly type: string }>(
  onMessage: (message: T) => void,
): void {
  const handler = useRef(onMessage);
  handler.current = onMessage;

  useEffect(() => {
    const listener = (event: MessageEvent<T>): void => handler.current(event.data);
    window.addEventListener("message", listener);
    vscode.postMessage({ type: "ready" });
    return () => window.removeEventListener("message", listener);
  }, []);
}
