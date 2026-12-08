import { useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";
import type { ExplorerState, LoadState } from "../../shared/explorerData";
import type { ExplorerToExtensionMessage, ExtensionToExplorerMessage } from "../../shared/messages";
import { countScripts, filterExtraTables, filterScriptTree } from "../../shared/scriptTree";
import { Codicon } from "../components/Codicon";
import { LoadStateView } from "../components/LoadStateView";
import { useExtensionMessages } from "../useExtensionMessages";
import { vscode } from "../vscodeApi";
import { ExtraTableList } from "./ExtraTableList";
import { ScriptTree } from "./ScriptTree";

type Tab = "scripts" | "extraTables";

/** UI state kept by VS Code while the sidebar is hidden. */
interface ExplorerUiState {
  readonly tab: Tab;
  readonly filter: string;
  readonly expanded: readonly string[];
}

const INITIAL_DATA: ExplorerState = {
  scripts: { status: "loading" },
  extraTables: { status: "loading" },
};

const TABS: readonly { readonly id: Tab; readonly label: string }[] = [
  { id: "scripts", label: "Scripts" },
  { id: "extraTables", label: "Extra Tables" },
];

function send(message: ExplorerToExtensionMessage): void {
  vscode.postMessage(message);
}

/**
 * The SuperOffice explorer sidebar: tabs for scripts and extra tables, with a shared filter.
 * @returns The explorer element.
 */
export function ExplorerApp(): ReactElement {
  const saved = useMemo(() => vscode.getState() as ExplorerUiState | undefined, []);
  const [data, setData] = useState<ExplorerState>(INITIAL_DATA);
  const [tab, setTab] = useState<Tab>(saved?.tab ?? "scripts");
  const [filter, setFilter] = useState(saved?.filter ?? "");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(saved?.expanded ?? []),
  );

  useExtensionMessages<ExtensionToExplorerMessage>((message) => {
    if (message.type === "state") {
      setData(message.state);
    }
  });

  useEffect(() => {
    const uiState: ExplorerUiState = { tab, filter, expanded: [...expanded] };
    vscode.setState(uiState);
  }, [tab, filter, expanded]);

  const toggleFolder = (path: string): void => {
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(path)) {
        next.add(path);
      }
      return next;
    });
  };

  const refresh = (): void => send({ type: "refresh" });
  const filtering = filter.trim().length > 0;

  return (
    <div className="explorer">
      <div className="tabs" role="tablist">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls="explorer-panel"
            className={tab === id ? "tab tab-active" : "tab"}
            onClick={() => setTab(id)}
          >
            {label}
            <Count
              count={
                id === "scripts"
                  ? loadedCount(data.scripts, countScripts)
                  : loadedCount(data.extraTables, (tables) => tables.length)
              }
            />
          </button>
        ))}
      </div>

      <div className="filter">
        <Codicon name="filter" />
        <input
          type="search"
          value={filter}
          placeholder={tab === "scripts" ? "Filter scripts" : "Filter tables and fields"}
          aria-label="Filter"
          onChange={(event) => setFilter(event.target.value)}
        />
      </div>

      <div id="explorer-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "scripts" ? (
          <LoadStateView state={data.scripts} noun="scripts" onRetry={refresh}>
            {(entries) => (
              <ScriptTree
                entries={filterScriptTree(entries, filter)}
                expanded={expanded}
                expandAll={filtering}
                onToggleFolder={toggleFolder}
                onOpenScript={(primaryKey) => send({ type: "openScript", primaryKey })}
                onDownloadScript={(primaryKey) => send({ type: "downloadScript", primaryKey })}
                onDownloadFolder={(path) => send({ type: "downloadFolder", path })}
              />
            )}
          </LoadStateView>
        ) : (
          <LoadStateView state={data.extraTables} noun="extra tables" onRetry={refresh}>
            {(tables) => (
              <ExtraTableList
                tables={filterExtraTables(tables, filter)}
                onOpenTable={(name) => send({ type: "openExtraTable", name })}
              />
            )}
          </LoadStateView>
        )}
      </div>
    </div>
  );
}

/** Number shown next to a tab label once its data has loaded. */
function Count({ count }: { readonly count: number | undefined }): ReactElement | null {
  return count === undefined ? null : <span className="tab-count">{count}</span>;
}

function loadedCount<T>(state: LoadState<T>, count: (data: T) => number): number | undefined {
  return state.status === "loaded" ? count(state.data) : undefined;
}
