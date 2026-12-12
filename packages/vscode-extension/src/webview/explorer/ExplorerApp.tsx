import { useState } from "react";
import type { ReactElement } from "react";
import { filterChangedScripts } from "../../shared/explorer/changedScripts";
import type { ChangedScriptItem } from "../../shared/explorer/changedScripts";
import { countEndpoints, filterEndpointGroups } from "../../shared/webapiTester/apiEndpoints";
import { EXPLORER_LOADING } from "../../shared/explorer/explorerData";
import type { ExplorerState, LoadState } from "../../shared/explorer/explorerData";
import type {
  ExplorerToExtensionMessage,
  ExtensionToExplorerMessage,
} from "../../shared/webviewProtocol/messages";
import {
  countScripts,
  filterExtraTables,
  filterScriptTree,
} from "../../shared/explorer/scriptTree";
import { Codicon } from "../components/Codicon";
import { LoadStateView } from "../components/LoadStateView";
import { Tabs } from "../components/Tabs";
import type { TabItem } from "../components/Tabs";
import { useHost } from "../host/useHost";
import { isString, isStringArray, oneOf } from "../../shared/unknownValue";
import { usePersistedState } from "../host/usePersistedState";
import { ChangesList } from "./ChangesList";
import { EndpointTree } from "./EndpointTree";
import { ExtraTableList } from "./ExtraTableList";
import { ScriptTree } from "./ScriptTree";
import "./explorer.css";

const EXPLORER_TABS = ["scripts", "extraTables", "endpoints", "changes"] as const;
type ExplorerTab = (typeof EXPLORER_TABS)[number];
const isExplorerTab = oneOf(EXPLORER_TABS);

const TAB_LABELS: Readonly<Record<ExplorerTab, string>> = {
  scripts: "Scripts",
  extraTables: "Extra Tables",
  endpoints: "API",
  changes: "Changes",
};

const FILTER_PLACEHOLDERS: Readonly<Record<ExplorerTab, string>> = {
  scripts: "Filter scripts",
  extraTables: "Filter tables and fields",
  endpoints: "Filter endpoints, for example get contact",
  changes: "Filter changed scripts",
};

type Send = (message: ExplorerToExtensionMessage) => void;

/**
 * The SuperOffice explorer sidebar: tabs for scripts, extra tables and WebAPI endpoints, with a
 * shared filter. The tab, the filter and which folders and groups are open survive hiding the sidebar.
 * @returns The explorer element.
 */
export function ExplorerApp(): ReactElement {
  const [data, setData] = useState<ExplorerState>(EXPLORER_LOADING);
  const [tab, setTab] = usePersistedState<ExplorerTab>("tab", "scripts", isExplorerTab);
  const [filter, setFilter] = usePersistedState("filter", "", isString);
  const [changes, setChanges] = useState<readonly ChangedScriptItem[]>([]);
  const send = useHost<ExtensionToExplorerMessage, ExplorerToExtensionMessage>((message) => {
    if (message.type === "changedScripts") {
      setChanges(message.items);
      return;
    }
    setData(message.state);
  });

  const counts: Readonly<Record<ExplorerTab, number | undefined>> = {
    scripts: loadedCount(data.scripts, countScripts),
    extraTables: loadedCount(data.extraTables, (tables) => tables.length),
    endpoints: loadedCount(data.endpoints, countEndpoints),
    changes: changes.length,
  };
  const tabs: readonly TabItem<ExplorerTab>[] = EXPLORER_TABS.map((id) => ({
    id,
    label: TAB_LABELS[id],
    count: counts[id],
  }));

  return (
    <div className="explorer">
      <Tabs label="SuperOffice" idPrefix="explorer" tabs={tabs} selected={tab} onSelect={setTab}>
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
        <TabPanel tab={tab} data={data} changes={changes} filter={filter} send={send} />
      </Tabs>
    </div>
  );
}

/** Props for {@link TabPanel}. */
interface TabPanelProps {
  readonly tab: ExplorerTab;
  readonly data: ExplorerState;
  readonly changes: readonly ChangedScriptItem[];
  readonly filter: string;
  readonly send: Send;
}

/**
 * The selected tab's content.
 * @param props - The tab, the explorer data, the changed scripts, the filter and how to message the host.
 * @returns The panel content.
 */
function TabPanel({ tab, data, changes, filter, send }: TabPanelProps): ReactElement {
  const refresh = (): void => send({ type: "refresh" });
  const filtering = filter.trim().length > 0;
  const [openGroups, setOpenGroups] = usePersistedState("openGroups", [], isStringArray);

  switch (tab) {
    case "scripts":
      return <ScriptsPanel data={data} filter={filter} send={send} />;
    case "changes":
      return (
        <ChangesList
          items={filterChangedScripts(changes, filter)}
          filtering={filtering}
          onOpenChange={(path) => send({ type: "openChange", path })}
          onOpenFile={(path) => send({ type: "openChangedFile", path })}
          onDiscard={(path) => send({ type: "discardChange", path })}
          onUpload={(path) => send({ type: "uploadChange", path })}
          onUploadAll={() => send({ type: "uploadAllChanges" })}
          emptyFocusId="explorer-tab-changes"
        />
      );
    case "extraTables":
      return (
        <LoadStateView state={data.extraTables} noun="extra tables" onRetry={refresh}>
          {(tables) => (
            <ExtraTableList
              tables={filterExtraTables(tables, filter)}
              onOpenTable={(name) => send({ type: "openExtraTable", name })}
            />
          )}
        </LoadStateView>
      );
    case "endpoints":
      return (
        <LoadStateView state={data.endpoints} noun="endpoints" onRetry={refresh}>
          {(groups) => (
            <EndpointTree
              groups={filterEndpointGroups(groups, filter)}
              expanded={new Set(openGroups)}
              expandAll={filtering}
              onToggleGroup={(name) => setOpenGroups((open) => toggled(open, name))}
              onOpenEndpoint={(id) => send({ type: "openEndpoint", id })}
            />
          )}
        </LoadStateView>
      );
  }
}

/**
 * The Scripts tab: the script tree, with its open folders kept while the view is hidden.
 * @param props - The explorer data, the filter and how to message the host.
 * @returns The panel content.
 */
function ScriptsPanel({
  data,
  filter,
  send,
}: Omit<TabPanelProps, "tab" | "changes">): ReactElement {
  const [openFolders, setOpenFolders] = usePersistedState("openFolders", [], isStringArray);
  return (
    <LoadStateView state={data.scripts} noun="scripts" onRetry={() => send({ type: "refresh" })}>
      {(entries) => (
        <ScriptTree
          entries={filterScriptTree(entries, filter)}
          expanded={new Set(openFolders)}
          expandAll={filter.trim().length > 0}
          onToggleFolder={(path) => setOpenFolders((open) => toggled(open, path))}
          onOpenScript={(primaryKey) => send({ type: "openScript", primaryKey })}
          onDownloadScript={(primaryKey) => send({ type: "downloadScript", primaryKey })}
          onDownloadFolder={(path) => send({ type: "downloadFolder", path })}
          onNewScript={(hierarchyId) => send({ type: "newScript", hierarchyId })}
        />
      )}
    </LoadStateView>
  );
}

/**
 * Adds a key to the list, or removes it when it is there.
 * @param list - The current keys.
 * @param key - The key to add or remove.
 * @returns A new list.
 */
function toggled(list: readonly string[], key: string): readonly string[] {
  return list.includes(key) ? list.filter((item) => item !== key) : [...list, key];
}

function loadedCount<T>(state: LoadState<T>, count: (data: T) => number): number | undefined {
  return state.status === "loaded" ? count(state.data) : undefined;
}
