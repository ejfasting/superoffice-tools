import { useState } from "react";
import type { ReactElement } from "react";
import type {
  ExtensionToRequestMessage,
  RequestOutcome,
  RequestTabContent,
  RequestToExtensionMessage,
} from "../../shared/webviewProtocol/messages";
import { Loading } from "../components/Status";
import { useHost } from "../host/useHost";
import { RequestForm } from "./RequestForm";
import "./request.css";

/**
 * A request tab for one WebAPI endpoint. It waits for the host to send the endpoint, then shows
 * the request form and the last request's outcome. See `shared/webviewProtocol/messages.ts` for the message flow.
 * @returns The request tab element.
 */
export function RequestApp(): ReactElement {
  const [content, setContent] = useState<RequestTabContent | undefined>(undefined);
  const [outcome, setOutcome] = useState<RequestOutcome | undefined>(undefined);
  const send = useHost<ExtensionToRequestMessage, RequestToExtensionMessage>((message) => {
    switch (message.type) {
      case "show":
        setContent(message.content);
        return;
      case "outcome":
        setOutcome(message.outcome);
        return;
    }
  });

  if (!content) {
    return <Loading>Loading...</Loading>;
  }
  return <RequestForm key={content.operation.id} content={content} outcome={outcome} send={send} />;
}
