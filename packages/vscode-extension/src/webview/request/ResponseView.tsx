import { useEffect, useRef } from "react";
import type { ReactElement } from "react";
import type {
  RequestOutcome,
  RequestToExtensionMessage,
} from "../../shared/webviewProtocol/messages";
import {
  displayBody,
  formatBytes,
  formatDuration,
  MAX_DISPLAY_BYTES,
  revealsResponse,
  statusCategory,
} from "../../shared/webapiTester/responseFormat";
import type { ApiResponse, DisplayBody } from "../../shared/webapiTester/responseFormat";
import { Codicon } from "../components/Codicon";
import { DataTable } from "../components/DataTable";
import { MethodBadge } from "../components/MethodBadge";
import { ErrorMessage, Loading, Note } from "../components/Status";
import { Tabs } from "../components/Tabs";
import { oneOf } from "../../shared/unknownValue";
import { usePersistedState } from "../host/usePersistedState";
import { JsonTree } from "./JsonTree";

const RESPONSE_TABS = ["body", "raw", "headers"] as const;
type ResponseTab = (typeof RESPONSE_TABS)[number];
const isResponseTab = oneOf(RESPONSE_TABS);

/** Props for {@link ResponseView}. */
export interface ResponseViewProps {
  /** The last request's outcome, or `undefined` before the first request. */
  readonly outcome: RequestOutcome | undefined;
  readonly send: (message: RequestToExtensionMessage) => void;
}

/**
 * The result of the last request: progress, an error, or the response with its status, time,
 * size, body (as a tree or raw text) and headers.
 * @param props - The outcome and how to message the host.
 * @returns The response section.
 */
export function ResponseView({ outcome, send }: ResponseViewProps): ReactElement {
  const sectionRef = useRef<HTMLElement>(null);
  const previousOutcome = useRef(outcome);
  // The host sends the same message for a live result and, when the tab loads again, for the
  // stored one. Only a live result follows "sending" within this page, so only it moves the page.
  useEffect(() => {
    if (revealsResponse(previousOutcome.current, outcome) && !isEditing(document.activeElement)) {
      sectionRef.current?.scrollIntoView({ block: "start", behavior: scrollBehavior() });
    }
    previousOutcome.current = outcome;
  }, [outcome]);

  return (
    <section ref={sectionRef} className="response" aria-labelledby="response-heading">
      <h2 id="response-heading">Response</h2>
      {outcome === undefined ? (
        <Note>Send the request to see the response here.</Note>
      ) : (
        <>
          <p className="response-target mono">
            <MethodBadge method={outcome.method} /> {outcome.url}
          </p>
          <Outcome outcome={outcome} send={send} />
        </>
      )}
    </section>
  );
}

/**
 * Scrolls smoothly unless the user asked the system for less motion.
 * @returns The behavior for `scrollIntoView`.
 */
function scrollBehavior(): ScrollBehavior {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

/**
 * Whether the user is typing in a field, where scrolling away would hide what they are editing.
 * @param element - The focused element.
 * @returns `true` for a text field, text area or drop-down.
 */
function isEditing(element: Element | null): boolean {
  return (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement
  );
}

function Outcome({
  outcome,
  send,
}: {
  readonly outcome: RequestOutcome;
  readonly send: ResponseViewProps["send"];
}): ReactElement {
  switch (outcome.kind) {
    case "sending":
      return <Loading>Sending...</Loading>;
    case "error":
      return <ErrorMessage>{outcome.message}</ErrorMessage>;
    case "response":
      return <ResponseDetails response={outcome.response} send={send} />;
  }
}

function ResponseDetails({
  response,
  send,
}: {
  readonly response: ApiResponse;
  readonly send: ResponseViewProps["send"];
}): ReactElement {
  const [tab, setTab] = usePersistedState<ResponseTab>("responseTab", "body", isResponseTab);
  const body = displayBody(response.body, response.contentType, response.truncated);
  const empty = body.kind === "empty";

  return (
    <>
      <ResponseSummary response={response} send={send} empty={empty} />

      {response.truncated && (
        <Note icon="warning">
          The body is {formatBytes(response.sizeBytes)}, so only the first{" "}
          {formatBytes(MAX_DISPLAY_BYTES)} is shown here. Copy and Open in editor use all of it.
        </Note>
      )}

      <Tabs
        label="Response views"
        idPrefix="response"
        tabs={[
          { id: "body", label: "Body" },
          { id: "raw", label: "Raw" },
          { id: "headers", label: "Headers", count: response.headers.length },
        ]}
        selected={tab}
        onSelect={setTab}
      >
        <div className="response-panel">
          <ResponsePanel tab={tab} body={body} response={response} />
        </div>
      </Tabs>
    </>
  );
}

/**
 * The status, time taken and size, with Copy and Open in editor.
 * @param props - The response, how to message the host, and whether there is a body to copy.
 * @returns The summary line.
 */
function ResponseSummary({
  response,
  send,
  empty,
}: {
  readonly response: ApiResponse;
  readonly send: ResponseViewProps["send"];
  readonly empty: boolean;
}): ReactElement {
  return (
    <p className="response-summary" role="status">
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
          onClick={() => send({ type: "copyResponse" })}
          disabled={empty}
        >
          <Codicon name="copy" /> Copy
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={() => send({ type: "openResponseInEditor" })}
          disabled={empty}
        >
          <Codicon name="go-to-file" /> Open in editor
        </button>
      </span>
    </p>
  );
}

function ResponsePanel({
  tab,
  body,
  response,
}: {
  readonly tab: ResponseTab;
  readonly body: DisplayBody;
  readonly response: ApiResponse;
}): ReactElement {
  if (tab === "headers") {
    return (
      <DataTable
        columns={[
          { header: "Header", className: "mono", cell: ([name]) => name },
          { header: "Value", className: "mono", cell: ([, value]) => value },
        ]}
        rows={response.headers}
        rowKey={(_header, index) => index}
      />
    );
  }
  switch (body.kind) {
    case "empty":
      return <Note>The response has no body.</Note>;
    case "json":
      return tab === "body" ? <JsonTree value={body.value} /> : <RawBody text={body.pretty} />;
    case "text":
      return <RawBody text={body.text} />;
  }
}

function RawBody({ text }: { readonly text: string }): ReactElement {
  return (
    <pre className="raw-body mono" tabIndex={0}>
      {text}
    </pre>
  );
}
