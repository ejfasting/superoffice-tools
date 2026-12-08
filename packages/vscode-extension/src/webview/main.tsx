import { createRoot } from "react-dom/client";
import type { WebviewKind } from "../shared/messages";
import { DetailsApp } from "./details/DetailsApp";
import { ExplorerApp } from "./explorer/ExplorerApp";
import { RequestApp } from "./request/RequestApp";
import "./styles.css";

const root = document.getElementById("root");
if (root) {
  const kind = root.dataset.view as WebviewKind | undefined;
  createRoot(root).render(
    kind === "details" ? <DetailsApp /> : kind === "request" ? <RequestApp /> : <ExplorerApp />,
  );
}
