import { useEffect, useRef } from "react";
import { postToExtension } from "./vscodeApi";

/**
 * Listens for messages from the extension and tells the extension, once, that the webview is ready,
 * so it sends the current data. The extension sends it again whenever the webview reloads.
 * @param onMessage - Called with each message whose `type` is a string. Need not be stable.
 */
export function useExtensionMessages<T extends { readonly type: string }>(
  onMessage: (message: T) => void,
): void {
  const handler = useRef(onMessage);
  handler.current = onMessage;

  useEffect(() => {
    const listener = (event: MessageEvent<unknown>): void => {
      const data = event.data;
      if (typeof data === "object" && data !== null && typeof (data as T).type === "string") {
        handler.current(data as T);
      }
    };
    window.addEventListener("message", listener);
    postToExtension({ type: "ready" });
    return () => window.removeEventListener("message", listener);
  }, []);
}
