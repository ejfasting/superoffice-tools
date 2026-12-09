import { createRoot } from "react-dom/client";
import type { ReactElement } from "react";
import type { WebviewKind } from "../shared/messages";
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

const root = document.getElementById("root");
if (root) {
  const View = VIEWS[(root.dataset.view as WebviewKind | undefined) ?? "explorer"];
  createRoot(root).render(<View />);
}
