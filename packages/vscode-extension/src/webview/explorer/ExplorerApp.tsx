import { useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";
import { countEndpoints, filterEndpointGroups } from "../../shared/apiEndpoints";
import type { EndpointGroup } from "../../shared/apiEndpoints";
import type { ExplorerState, LoadState } from "../../shared/explorerData";
import type { ExplorerToExtensionMessage, ExtensionToExplorerMessage } from "../../shared/messages";
import { countScripts, filterExtraTables, filterScriptTree } from "../../shared/scriptTree";
import { Codicon } from "../components/Codicon";
import { LoadStateView } from "../components/LoadStateView";
import { useExtensionMessages } from "../useExtensionMessages";
import { vscode } from "../vscodeApi";
import { EndpointTree } from "./EndpointTree";
import { ExtraTableList } from "./ExtraTableList";
import { ScriptTree } from "./ScriptTree";

type Tab = "scripts" | "extraTables" | "api";

/** UI state kept by VS Code while the sidebar is hidden. */
interface ExplorerUiState {
  readonly tab: Tab;
  readonly filter: string;
  readonly expanded: readonly string[];
  /** Open groups in the API tab. */
  readonly apiExpanded?: readonly string[];
}

const INITIAL_DATA: ExplorerState = {
  scripts: { status: "loading" },
  extraTables: { status: "loading" },
};

const TABS: readonly { readonly id: Tab; readonly label: string }[] = [
  { id: "scripts", label: "Scripts" },
  { id: "extraTables", label: "Extra Tables" },
  { id: "api", label: "API" },
];

const FILTER_PLACEHOLDERS: Readonly<Record<Tab, string>> = {
  scripts: "Filter scripts",
  extraTables: "Filter tables and fields",
  api: "Filter endpoints, for example get contact",
};

function send(message: ExplorerToExtensionMessage): void {
  vscode.postMessage(message);
}

/**
 * The SuperOffice explorer sidebar: tabs for scripts, extra tables and WebAPI endpoints, with a shared filter.
 * @returns The explorer element.
 */
export function ExplorerApp(): ReactElement {
  const saved = useMemo(() => vscode.getState() as ExplorerUiState | undefined, []);
  const [data, setData] = useState<ExplorerState>(INITIAL_DATA);
  const [endpoints, setEndpoints] = useState<LoadState<readonly EndpointGroup[]>>({
    status: "loading",
  });
  const [tab, setTab] = useState<Tab>(saved?.tab ?? "scripts");
  const [filter, setFilter] = useState(saved?.filter ?? "");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(saved?.expanded ?? []),
  );
  const [apiExpanded, setApiExpanded] = useState<ReadonlySet<string>>(
    () => new Set(saved?.apiExpanded ?? []),
  );

  useExtensionMessages<ExtensionToExplorerMessage>((message) => {
    if (message.type === "state") {
      setData(message.state);
    } else if (message.type === "endpoints") {
      setEndpoints(message.endpoints);
    }
  });

  useEffect(() => {
    const uiState: ExplorerUiState = {
      tab,
      filter,
      expanded: [...expanded],
      apiExpanded: [...apiExpanded],
    };
    vscode.setState(uiState);
  }, [tab, filter, expanded, apiExpanded]);

  const toggleFolder = (path: string): void => setExpanded((current) => toggled(current, path));
  const toggleGroup = (name: string): void => setApiExpanded((current) => toggled(current, name));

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
                  : id === "extraTables"
                    ? loadedCount(data.extraTables, (tables) => tables.length)
                    : loadedCount(endpoints, countEndpoints)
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
          placeholder={FILTER_PLACEHOLDERS[tab]}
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
        ) : tab === "extraTables" ? (
          <LoadStateView state={data.extraTables} noun="extra tables" onRetry={refresh}>
            {(tables) => (
              <ExtraTableList
                tables={filterExtraTables(tables, filter)}
                onOpenTable={(name) => send({ type: "openExtraTable", name })}
              />
            )}
          </LoadStateView>
        ) : (
          <LoadStateView state={endpoints} noun="endpoints" onRetry={refresh}>
            {(groups) => (
              <EndpointTree
                groups={filterEndpointGroups(groups, filter)}
                expanded={apiExpanded}
                expandAll={filtering}
                onToggleGroup={toggleGroup}
                onOpenEndpoint={(id) => send({ type: "openEndpoint", id })}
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

/** Adds or removes a key, returning a new set. */
function toggled(current: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const next = new Set(current);
  if (!next.delete(key)) {
    next.add(key);
  }
  return next;
}

function loadedCount<T>(state: LoadState<T>, count: (data: T) => number): number | undefined {
  return state.status === "loaded" ? count(state.data) : undefined;
}
