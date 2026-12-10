import type { ReactElement } from "react";
import { localizeEncoded } from "../../shared/superoffice/encodedValue";
import type { ScriptInfo } from "../../shared/explorer/explorerData";
import { Codicon } from "../components/Codicon";
import { DataTable } from "../components/DataTable";
import { PageHeader } from "../components/PageHeader";

/** Props for {@link ScriptDetails}. */
export interface ScriptDetailsProps {
  readonly script: ScriptInfo;
  readonly onDownload: () => void;
}

/**
 * A script's IDs, folder and archive columns, with a Download button.
 * @param props - The script and the download action.
 * @returns The details page.
 */
export function ScriptDetails({ script, onDownload }: ScriptDetailsProps): ReactElement {
  return (
    <main className="page">
      <PageHeader
        icon="file-code"
        kind="CRMScript"
        title={script.name}
        actions={
          <button type="button" className="button" onClick={onDownload}>
            <Codicon name="cloud-download" /> Download
          </button>
        }
      />
      <ScriptSummary script={script} />
      <ArchiveColumns columns={script.columns} />
      <details className="raw">
        <summary>Raw JSON</summary>
        <pre className="mono">{JSON.stringify(script, null, 2)}</pre>
      </details>
    </main>
  );
}

/**
 * The script's IDs and folder.
 * @param props - The script.
 * @returns The summary section.
 */
function ScriptSummary({ script }: { readonly script: ScriptInfo }): ReactElement {
  const summary: readonly [string, string][] = [
    ["Primary key", String(script.primaryKey)],
    ["Include ID", localizeEncoded(script.includeId, navigator.language)],
    ["Script ID", localizeEncoded(script.ejscriptId, navigator.language)],
    ["Folder", script.path || "(root)"],
  ];
  return (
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
  );
}

/**
 * The script's archive columns, with encoded values decoded and the raw value as a tooltip.
 * @param props - The columns, by name.
 * @returns The columns section.
 */
function ArchiveColumns({ columns }: { readonly columns: ScriptInfo["columns"] }): ReactElement {
  return (
    <section aria-labelledby="columns-heading">
      <h2 id="columns-heading">Archive columns</h2>
      <DataTable
        rows={Object.entries(columns)}
        rowKey={([column]) => column}
        columns={[
          { header: "Column", className: "mono", cell: ([column]) => column },
          {
            header: "Value",
            className: "mono",
            title: ([, value]) => value,
            cell: ([, value]) => localizeEncoded(value, navigator.language),
          },
        ]}
      />
    </section>
  );
}
