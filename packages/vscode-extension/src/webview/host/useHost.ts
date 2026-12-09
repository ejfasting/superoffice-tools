import { useCallback, useEffect, useRef } from "react";
import type { ReadyMessage } from "../../shared/webviewProtocol/messages";
import { vscode } from "./vscodeApi";

/**
 * Connects a view to the extension host. It listens for the host's messages and, once, tells the
 * host the view is ready, so the host sends the current data. The host sends it again whenever the
 * view reloads, for example after the tab was hidden.
 * @param onMessage - Called with each message from the host. Need not be stable.
 * @returns A function that sends a message to the host.
 */
export function useHost<FromHost extends { readonly type: string }, ToHost>(
  onMessage: (message: FromHost) => void,
): (message: ToHost) => void {
  const handler = useRef(onMessage);
  handler.current = onMessage;

  useEffect(() => {
    const listener = (event: MessageEvent<FromHost>): void => handler.current(event.data);
    window.addEventListener("message", listener);
    const ready: ReadyMessage = { type: "ready" };
    vscode.postMessage(ready);
    return () => window.removeEventListener("message", listener);
  }, []);

  return useCallback((message: ToHost) => vscode.postMessage(message), []);
}
