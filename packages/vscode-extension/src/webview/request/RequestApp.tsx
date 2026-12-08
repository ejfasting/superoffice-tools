import { useEffect, useState } from "react";
import type { KeyboardEvent, ReactElement } from "react";
import type { ApiParameter } from "@ejfasting/webapi-spec";
import { displayPath } from "../../shared/apiEndpoints";
import { buildRequest } from "../../shared/apiRequest";
import type { RequestInput } from "../../shared/apiRequest";
import type {
  ExtensionToRequestMessage,
  RequestOutcome,
  RequestTabContent,
  RequestToExtensionMessage,
} from "../../shared/messages";
import { initialRequestInput } from "../../shared/requestTab";
import { Codicon } from "../components/Codicon";
import { MethodBadge } from "../components/MethodBadge";
import { useExtensionMessages } from "../useExtensionMessages";
import { vscode } from "../vscodeApi";
import { ResponseView } from "./ResponseView";

/** What VS Code keeps for the tab while it is hidden: the user's input. */
interface RequestUiState {
  readonly operationId: string;
  readonly input: RequestInput;
}

function send(message: RequestToExtensionMessage): void {
  vscode.postMessage(message);
}

/**
 * A request tab for one WebAPI endpoint: the endpoint's description, inputs for its parameters,
 * headers and body, a Send button, and the response below.
 * @returns The request tab element.
 */
export function RequestApp(): ReactElement {
  const [content, setContent] = useState<RequestTabContent | undefined>(undefined);
  const [input, setInput] = useState<RequestInput | undefined>(undefined);
  const [outcome, setOutcome] = useState<RequestOutcome | undefined>(undefined);
  const [errors, setErrors] = useState<readonly string[]>([]);

  useExtensionMessages<ExtensionToRequestMessage>((message) => {
    if (message.type === "show") {
      const saved = vscode.getState() as RequestUiState | undefined;
      setContent(message.content);
      setInput(
        saved?.operationId === message.content.operation.id
          ? saved.input
          : initialRequestInput(message.content),
      );
    } else if (message.type === "outcome") {
      setOutcome(message.outcome);
    }
  });

  useEffect(() => {
    if (content && input) {
      const uiState: RequestUiState = { operationId: content.operation.id, input };
      vscode.setState(uiState);
    }
  }, [content, input]);

  if (!content || !input) {
    return (
      <p className="status" role="status">
        <Codicon name="loading" spin /> Loading...
      </p>
    );
  }

  const { operation } = content;
  const built = buildRequest(operation, input, content.webApiUri);
  const sending = outcome?.kind === "sending";

  const sendRequest = (): void => {
    if (!built.ok) {
      setErrors(built.errors);
      return;
    }
    setErrors([]);
    send({ type: "send", input });
  };
  const setParam = (name: string, value: string): void =>
    setInput({ ...input, params: { ...input.params, [name]: value } });
  const setHeader = (name: string, value: string): void =>
    setInput({ ...input, headers: { ...input.headers, [name]: value } });
  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      sendRequest();
    }
  };

  return (
    <main className="details request" onKeyDown={onKeyDown}>
      <header>
        <p className="details-kind">
          <Codicon name="globe" /> WebAPI endpoint
        </p>
        <h1 className="request-title">
          <MethodBadge method={operation.method} />
          <span className="mono">{displayPath(operation.path)}</span>
        </h1>
        {operation.summary && <p>{operation.summary}</p>}
        {operation.description && operation.description !== operation.summary && (
          <details className="raw">
            <summary>Description</summary>
            <p className="description">{operation.description}</p>
          </details>
        )}
      </header>

      <div className="send-bar">
        <code className="send-url mono" title="The request URL">
          {built.ok ? built.request.url : operation.path}
        </code>
        <button
          type="button"
          className="button"
          onClick={sendRequest}
          disabled={sending}
          title="Send (Ctrl+Enter)"
        >
          <Codicon name={content.mutating ? "warning" : "play"} /> Send
        </button>
      </div>
      <p className="hint">
        Sends to {hostOf(content.webApiUri)} as the signed-in user.
        {content.mutating && " This request may change data, so you are asked before it is sent."}
      </p>

      {errors.length > 0 && (
        <div className="status status-error" role="alert">
          <p>Fix these before sending:</p>
          <ul>
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      {operation.fileUpload && (
        <p className="status" role="note">
          <Codicon name="info" /> This endpoint takes a file upload, which the tester cannot send
          yet.
        </p>
      )}

      <ParameterSection
        title="Parameters"
        id="parameters"
        parameters={operation.parameters}
        values={input.params}
        onChange={setParam}
        empty="This endpoint has no parameters."
      />

      <details className="raw">
        <summary>Headers ({content.commonHeaders.length} optional)</summary>
        <ParameterSection
          title={undefined}
          id="headers"
          parameters={content.commonHeaders}
          values={input.headers}
          onChange={setHeader}
          empty="No optional headers."
        />
      </details>

      {operation.body && (
        <section aria-labelledby="body-heading">
          <h2 id="body-heading">
            Body{operation.body.required && <span aria-label="required"> *</span>}
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setInput({ ...input, body: content.initialBody })}
            >
              <Codicon name="discard" /> Reset
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setInput({ ...input, body: formatJson(input.body) })}
            >
              <Codicon name="json" /> Format
            </button>
          </h2>
          {operation.body.description && <p className="hint">{operation.body.description}</p>}
          <textarea
            className="body-editor mono"
            aria-labelledby="body-heading"
            spellCheck={false}
            rows={Math.min(24, Math.max(6, input.body.split("\n").length + 1))}
            value={input.body}
            onChange={(event) => setInput({ ...input, body: event.target.value })}
          />
        </section>
      )}

      <ResponseView outcome={outcome} />
    </main>
  );
}

/** Props for {@link ParameterSection}. */
interface ParameterSectionProps {
  /** Section heading, or `undefined` when the surrounding element already labels it. */
  readonly title: string | undefined;
  readonly id: string;
  readonly parameters: readonly ApiParameter[];
  readonly values: Readonly<Record<string, string>>;
  readonly onChange: (name: string, value: string) => void;
  readonly empty: string;
}

function ParameterSection({
  title,
  id,
  parameters,
  values,
  onChange,
  empty,
}: ParameterSectionProps): ReactElement {
  return (
    <section aria-labelledby={title === undefined ? undefined : `${id}-heading`}>
      {title !== undefined && <h2 id={`${id}-heading`}>{title}</h2>}
      {parameters.length === 0 ? (
        <p className="status">{empty}</p>
      ) : (
        <table className="grid params">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Value</th>
              <th scope="col">Description</th>
            </tr>
          </thead>
          <tbody>
            {parameters.map((parameter) => {
              const inputId = `${id}-${parameter.in}-${parameter.name}`;
              return (
                <tr key={`${parameter.in}:${parameter.name}`}>
                  <td>
                    <label htmlFor={inputId} className="mono">
                      {parameter.name}
                      {parameter.required && <span aria-label="required"> *</span>}
                    </label>
                    <div className="hint">
                      {parameter.in} · {parameterType(parameter)}
                    </div>
                  </td>
                  <td>
                    <ParameterInput
                      id={inputId}
                      parameter={parameter}
                      value={values[parameter.name] ?? ""}
                      onChange={(value) => onChange(parameter.name, value)}
                    />
                  </td>
                  <td id={`${inputId}-description`} className="description">
                    {parameter.description}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

function ParameterInput({
  id,
  parameter,
  value,
  onChange,
}: {
  readonly id: string;
  readonly parameter: ApiParameter;
  readonly value: string;
  readonly onChange: (value: string) => void;
}): ReactElement {
  const common = {
    id,
    className: "input mono",
    value,
    "aria-required": parameter.required,
    "aria-describedby": `${id}-description`,
  };
  if (parameter.enum !== undefined || parameter.type === "boolean") {
    const options = parameter.enum?.map(String) ?? ["true", "false"];
    return (
      <select {...common} onChange={(event) => onChange(event.target.value)}>
        <option value="">{parameter.required ? "Choose..." : "(not set)"}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }
  return (
    <input
      {...common}
      type="text"
      inputMode={
        parameter.type === "integer" || parameter.type === "number" ? "numeric" : undefined
      }
      placeholder={parameter.type === "array" ? "Comma-separated values" : undefined}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function parameterType(parameter: ApiParameter): string {
  if (parameter.type === "array") {
    return `array of ${parameter.itemType ?? "values"}`;
  }
  return parameter.format === undefined
    ? parameter.type
    : `${parameter.type} (${parameter.format})`;
}

function formatJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text; // Leave invalid JSON as typed; Send reports the problem.
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
