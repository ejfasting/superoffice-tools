import { useState } from "react";
import type { ReactElement } from "react";
import { localizeEncoded } from "../../shared/encodedValue";
import type { ExtraTable, ScriptInfo } from "../../shared/explorerData";
import type {
  DetailsContent,
  DetailsToExtensionMessage,
  ExtensionToDetailsMessage,
} from "../../shared/messages";
import { Codicon } from "../components/Codicon";
import { useExtensionMessages } from "../useExtensionMessages";
import { vscode } from "../vscodeApi";

function send(message: DetailsToExtensionMessage): void {
  vscode.postMessage(message);
}

/**
 * An editor tab showing the details of a script or an extra table.
 * @returns The details element.
 */
export function DetailsApp(): ReactElement {
  const [content, setContent] = useState<DetailsContent | undefined>(undefined);

  useExtensionMessages<ExtensionToDetailsMessage>((message) => {
    if (message.type === "show") {
      setContent(message.content);
    }
  });

  if (!content) {
    return (
      <p className="status" role="status">
        <Codicon name="loading" spin /> Loading...
      </p>
    );
  }
  return content.kind === "script" ? (
    <ScriptDetails script={content.script} />
  ) : (
    <ExtraTableDetails table={content.table} />
  );
}

function ScriptDetails({ script }: { readonly script: ScriptInfo }): ReactElement {
  const summary: readonly [string, string][] = [
    ["Primary key", String(script.primaryKey)],
    ["Include ID", localizeEncoded(script.includeId, navigator.language)],
    ["Script ID", localizeEncoded(script.ejscriptId, navigator.language)],
    ["Folder", script.path || "(root)"],
  ];

  return (
    <main className="details">
      <header className="details-header">
        <div>
          <p className="details-kind">
            <Codicon name="file-code" /> CRMScript
          </p>
          <h1>{script.name}</h1>
        </div>
        <button
          type="button"
          className="button"
          onClick={() => send({ type: "downloadScript", primaryKey: script.primaryKey })}
        >
          <Codicon name="cloud-download" /> Download
        </button>
      </header>

      <section aria-labelledby="summary-heading">
        <h2 id="summary-heading">Summary</h2>
        <dl className="properties">
          {summary.map(([label, value]) => (
            <div key={label} className="property">
              <dt>{label}</dt>
              <dd>{value || "—"}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="columns-heading">
        <h2 id="columns-heading">Archive columns</h2>
        <table className="grid">
          <thead>
            <tr>
              <th scope="col">Column</th>
              <th scope="col">Value</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(script.columns).map(([column, value]) => (
              <tr key={column}>
                <td className="mono">{column}</td>
                <td className="mono" title={value}>
                  {localizeEncoded(value, navigator.language)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <details className="raw">
        <summary>Raw JSON</summary>
        <pre className="mono">{JSON.stringify(script, null, 2)}</pre>
      </details>
    </main>
  );
}

function ExtraTableDetails({ table }: { readonly table: ExtraTable }): ReactElement {
  return (
    <main className="details">
      <header className="details-header">
        <div>
          <p className="details-kind">
            <Codicon name="database" /> Extra table
          </p>
          <h1>{table.name}</h1>
        </div>
      </header>

      <section aria-labelledby="fields-heading">
        <h2 id="fields-heading">
          Fields <span className="badge">{table.fields.length}</span>
        </h2>
        {table.fields.length === 0 ? (
          <p className="status">This table has no fields.</p>
        ) : (
          <table className="grid">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Type</th>
                <th scope="col">Description</th>
              </tr>
            </thead>
            <tbody>
              {table.fields.map((field) => (
                <tr key={field.name}>
                  <td className="mono">{field.name}</td>
                  <td
                    title={
                      field.type.code === undefined ? undefined : `Type code ${field.type.code}`
                    }
                  >
                    {field.type.name}
                  </td>
                  <td>{field.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
