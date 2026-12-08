import { useState } from "react";
import type { ReactElement } from "react";
import type { RequestOutcome, RequestToExtensionMessage } from "../../shared/messages";
import {
  displayBody,
  formatBytes,
  formatDuration,
  MAX_DISPLAY_BYTES,
  statusCategory,
} from "../../shared/responseFormat";
import type { ApiResponse } from "../../shared/responseFormat";
import { Codicon } from "../components/Codicon";
import { MethodBadge } from "../components/MethodBadge";
import { vscode } from "../vscodeApi";
import { JsonTree } from "./JsonTree";

type ResponseTab = "body" | "raw" | "headers";

const TABS: readonly { readonly id: ResponseTab; readonly label: string }[] = [
  { id: "body", label: "Body" },
  { id: "raw", label: "Raw" },
  { id: "headers", label: "Headers" },
];

function send(message: RequestToExtensionMessage): void {
  vscode.postMessage(message);
}

/**
 * The result of the last request: progress, an error, or the response with its status, time,
 * size, body (as a tree or raw text) and headers.
 * @param props - The outcome, or `undefined` before the first request.
 * @returns The response section.
 */
export function ResponseView({
  outcome,
}: {
  readonly outcome: RequestOutcome | undefined;
}): ReactElement {
  return (
    <section className="response" aria-labelledby="response-heading" aria-live="polite">
      <h2 id="response-heading">Response</h2>
      {outcome === undefined ? (
        <p className="status">Send the request to see the response here.</p>
      ) : (
        <>
          <p className="response-target mono">
            <MethodBadge method={outcome.method} /> {outcome.url}
          </p>
          {outcome.kind === "sending" && (
            <p className="status" role="status">
              <Codicon name="loading" spin /> Sending...
            </p>
          )}
          {outcome.kind === "error" && (
            <div className="status status-error" role="alert">
              <Codicon name="error" /> {outcome.message}
            </div>
          )}
          {outcome.kind === "response" && <ResponseDetails response={outcome.response} />}
        </>
      )}
    </section>
  );
}

function ResponseDetails({ response }: { readonly response: ApiResponse }): ReactElement {
  const [tab, setTab] = useState<ResponseTab>("body");
  const body = displayBody(response.body, response.contentType, response.truncated);
  const rawText = body.kind === "json" ? body.pretty : response.body;

  return (
    <>
      <div className="response-summary">
        <span className={`http-status status-${statusCategory(response.status)}`}>
          {response.status} {response.statusText}
        </span>
        <span title="Time taken">
          <Codicon name="watch" /> {formatDuration(response.durationMs)}
        </span>
        <span title="Body size">
          <Codicon name="file-binary" /> {formatBytes(response.sizeBytes)}
        </span>
        <span className="response-actions">
          <button
            type="button"
            className="button button-secondary"
            onClick={() => send({ type: "copy", text: rawText })}
            disabled={body.kind === "empty"}
          >
            <Codicon name="copy" /> Copy
          </button>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => send({ type: "openResponseInEditor" })}
            disabled={body.kind === "empty"}
          >
            <Codicon name="go-to-file" /> Open in editor
          </button>
        </span>
      </div>

      {response.truncated && (
        <p className="status" role="status">
          <Codicon name="warning" /> The body is {formatBytes(response.sizeBytes)}, so only the
          first {formatBytes(MAX_DISPLAY_BYTES)} is shown here. Open it in an editor to see all of
          it.
        </p>
      )}

      <div className="tabs" role="tablist" aria-label="Response views">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`response-tab-${id}`}
            aria-selected={tab === id}
            aria-controls="response-panel"
            className={tab === id ? "tab tab-active" : "tab"}
            onClick={() => setTab(id)}
          >
            {label}
            {id === "headers" && <span className="tab-count">{response.headers.length}</span>}
          </button>
        ))}
      </div>

      <div
        id="response-panel"
        className="response-panel"
        role="tabpanel"
        aria-labelledby={`response-tab-${tab}`}
      >
        {tab === "headers" ? (
          <table className="grid">
            <thead>
              <tr>
                <th scope="col">Header</th>
                <th scope="col">Value</th>
              </tr>
            </thead>
            <tbody>
              {response.headers.map(([name, value]) => (
                <tr key={name}>
                  <td className="mono">{name}</td>
                  <td className="mono">{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : body.kind === "empty" ? (
          <p className="status">The response has no body.</p>
        ) : tab === "body" && body.kind === "json" ? (
          <JsonTree value={body.value} />
        ) : (
          <pre className="raw-body mono" tabIndex={0}>
            {rawText}
          </pre>
        )}
      </div>
    </>
  );
}
