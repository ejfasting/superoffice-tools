import { createRoot } from "react-dom/client";
import type { ReactElement } from "react";
import type { WebviewKind } from "../shared/webviewProtocol/messages";
import { DetailsApp } from "./details/DetailsApp";
import { ExplorerApp } from "./explorer/ExplorerApp";
import { RequestApp } from "./request/RequestApp";
import "./styles.css";

/** The view each webview kind shows; the host sets the kind in `data-view` on the root element. */
const VIEWS: Readonly<Record<WebviewKind, () => ReactElement>> = {
  explorer: ExplorerApp,
  details: DetailsApp,
  request: RequestApp,
};

function isWebviewKind(value: string | undefined): value is WebviewKind {
  return value !== undefined && Object.hasOwn(VIEWS, value);
}

const root = document.getElementById("root");
if (root) {
  const view = root.dataset.view;
  const View = VIEWS[isWebviewKind(view) ? view : "explorer"];
  createRoot(root).render(<View />);
}
