import type { ApiOperation } from "@ejfasting/webapi-spec";
import { useState } from "react";
import type { KeyboardEvent, ReactElement } from "react";
import { displayPath } from "../../shared/webapiTester/apiEndpoints";
import { buildRequest, hostOf, isRequestInput } from "../../shared/webapiTester/apiRequest";
import type { RequestInput } from "../../shared/webapiTester/apiRequest";
import type {
  RequestOutcome,
  RequestTabContent,
  RequestToExtensionMessage,
} from "../../shared/webviewProtocol/messages";
import { initialRequestInput } from "../../shared/webapiTester/requestTab";
import { Codicon } from "../components/Codicon";
import { ErrorMessage, Note } from "../components/Status";
import { isSendShortcut } from "../../shared/keyboard/sendShortcut";
import { MethodBadge } from "../components/MethodBadge";
import { PageHeader } from "../components/PageHeader";
import { usePersistedState } from "../host/usePersistedState";
import { BodyEditor } from "./BodyEditor";
import { ParameterTable } from "./ParameterTable";
import { ResponseView } from "./ResponseView";

/** Props for {@link RequestForm}. */
export interface RequestFormProps {
  readonly content: RequestTabContent;
  readonly outcome: RequestOutcome | undefined;
  readonly send: (message: RequestToExtensionMessage) => void;
}

/**
 * The endpoint's description, inputs for its parameters, headers and body, a Send button, and the
 * response below. The input survives hiding the tab.
 * @param props - The endpoint, the last outcome and how to message the host.
 * @returns The form element.
 */
export function RequestForm({ content, outcome, send }: RequestFormProps): ReactElement {
  const { operation } = content;
  const [input, setInput] = usePersistedState<RequestInput>(
    `input:${operation.id}`,
    () => initialRequestInput(content),
    isRequestInput,
  );
  // Errors show only after the user tried to send, and disappear as soon as they are fixed.
  const [attempted, setAttempted] = useState(false);

  // Built here only to preview the URL and report errors; the host builds the request it sends.
  const built = buildRequest(operation, input, content.webApiUri);
  const sending = outcome?.kind === "sending";

  const sendRequest = (): void => {
    setAttempted(true);
    if (built.ok && !sending) {
      send({ type: "sendRequest", input });
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (isSendShortcut(event)) {
      event.preventDefault();
      sendRequest();
    }
  };

  return (
    <main className="page" onKeyDown={onKeyDown}>
      <OperationHeader operation={operation} />
      <SendBar
        url={built.ok ? built.request.url : operation.path}
        webApiUri={content.webApiUri}
        mutating={content.mutating}
        sending={sending}
        onSend={sendRequest}
      />
      {attempted && !built.ok && <ValidationErrors errors={built.errors} />}
      {operation.fileUpload && (
        <Note icon="info" role="note">
          This endpoint takes a file upload, which the tester cannot send yet.
        </Note>
      )}
      <RequestInputs content={content} input={input} setInput={setInput} />
      <ResponseView outcome={outcome} send={send} />
    </main>
  );
}

/**
 * The page header: method, path, summary, and the description when it says more.
 * @param props - The endpoint.
 * @returns The header element.
 */
function OperationHeader({ operation }: { readonly operation: ApiOperation }): ReactElement {
  return (
    <PageHeader
      icon="globe"
      kind="WebAPI endpoint"
      title={
        <span className="request-title">
          <MethodBadge method={operation.method} />
          <span className="mono">{displayPath(operation.path)}</span>
        </span>
      }
    >
      {operation.summary && <p>{operation.summary}</p>}
      {operation.description && operation.description !== operation.summary && (
        <details className="raw">
          <summary>Description</summary>
          <p className="description">{operation.description}</p>
        </details>
      )}
    </PageHeader>
  );
}

/** Props for {@link SendBar}. */
interface SendBarProps {
  /** The request URL, or the endpoint path while the input has errors. */
  readonly url: string;
  readonly webApiUri: string;
  readonly mutating: boolean;
  readonly sending: boolean;
  readonly onSend: () => void;
}

/**
 * The request URL, the Send button and where the request goes.
 * @param props - The URL, the tenant, whether the request may change data and whether one is
 * being sent, and what Send does.
 * @returns The send bar and its hint.
 */
function SendBar({ url, webApiUri, mutating, sending, onSend }: SendBarProps): ReactElement {
  return (
    <>
      <div className="send-bar">
        <code className="send-url mono" title="The request URL">
          {url}
        </code>
        <button
          type="button"
          className="button"
          onClick={onSend}
          disabled={sending}
          title="Send (Ctrl+Enter)"
        >
          <Codicon name={mutating ? "warning" : "play"} /> Send
        </button>
      </div>
      <p className="hint">
        Sends to {hostOf(webApiUri)} as the signed-in user.
        {mutating && " This request may change data, so you are asked before it is sent."}
      </p>
    </>
  );
}

/** Props for {@link RequestInputs}. */
interface RequestInputsProps {
  readonly content: RequestTabContent;
  readonly input: RequestInput;
  readonly setInput: (input: RequestInput) => void;
}

/**
 * The inputs for the parameters, the optional headers and the body.
 * @param props - The endpoint, what the user filled in, and how to change it.
 * @returns The input sections.
 */
function RequestInputs({ content, input, setInput }: RequestInputsProps): ReactElement {
  const { operation } = content;
  return (
    <>
      <section aria-labelledby="parameters-heading">
        <h2 id="parameters-heading">Parameters</h2>
        <ParameterTable
          idPrefix="parameters"
          parameters={operation.parameters}
          values={input.params}
          onChange={(name, value) =>
            setInput({ ...input, params: { ...input.params, [name]: value } })
          }
          empty="This endpoint has no parameters."
        />
      </section>

      <details className="raw">
        <summary>Headers ({content.commonHeaders.length} optional)</summary>
        <ParameterTable
          idPrefix="headers"
          parameters={content.commonHeaders}
          values={input.headers}
          onChange={(name, value) =>
            setInput({ ...input, headers: { ...input.headers, [name]: value } })
          }
          empty="No optional headers."
        />
      </details>

      {operation.body && (
        <BodyEditor
          body={operation.body}
          value={input.body}
          initialValue={content.initialBody}
          onChange={(body) => setInput({ ...input, body })}
        />
      )}
    </>
  );
}

function ValidationErrors({ errors }: { readonly errors: readonly string[] }): ReactElement {
  return <ErrorMessage details={errors}>Fix these before sending:</ErrorMessage>;
}
