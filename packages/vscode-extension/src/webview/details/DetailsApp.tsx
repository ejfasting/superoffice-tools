import { useState } from "react";
import type { ReactElement } from "react";
import type {
  DetailsContent,
  DetailsToExtensionMessage,
  ExtensionToDetailsMessage,
} from "../../shared/webviewProtocol/messages";
import { Loading } from "../components/Status";
import { useHost } from "../host/useHost";
import { ExtraTableDetails } from "./ExtraTableDetails";
import { ScriptDetails } from "./ScriptDetails";
import "./details.css";

/**
 * An editor tab showing the details of a script or an extra table.
 * @returns The details element.
 */
export function DetailsApp(): ReactElement {
  const [content, setContent] = useState<DetailsContent | undefined>(undefined);
  const send = useHost<ExtensionToDetailsMessage, DetailsToExtensionMessage>((message) =>
    setContent(message.content),
  );

  if (!content) {
    return <Loading>Loading...</Loading>;
  }
  switch (content.kind) {
    case "script":
      return (
        <ScriptDetails
          script={content.script}
          onDownload={() => send({ type: "downloadScript", primaryKey: content.script.primaryKey })}
        />
      );
    case "extraTable":
      return <ExtraTableDetails table={content.table} />;
  }
}
