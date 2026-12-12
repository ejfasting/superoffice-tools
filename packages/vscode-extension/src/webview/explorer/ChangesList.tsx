import type { ReactElement } from "react";
import type { ChangedScriptItem } from "../../shared/explorer/changedScripts";
import { Codicon } from "../components/Codicon";
import { Note } from "../components/Status";
import { ActionButton } from "./ScriptTree";

/** Props for {@link ChangesList}. */
export interface ChangesListProps {
  readonly items: readonly ChangedScriptItem[];
  /** Whether the list is filtered, so an empty list says so instead of "no changes". */
  readonly filtering: boolean;
  readonly onOpenChange: (path: string) => void;
  readonly onOpenFile: (path: string) => void;
  readonly onDiscard: (path: string) => void;
}

/**
 * The Changes tab: the downloaded scripts whose local file differs from the stored SuperOffice
 * version, drawn with the same rows as the Scripts tab. Clicking a row opens the diff; its hover
 * buttons open the file or discard the changes.
 * @param props - The changed scripts and what to do with them.
 * @returns The list, or a note when it is empty.
 */
export function ChangesList(props: ChangesListProps): ReactElement {
  if (props.items.length === 0) {
    return (
      <Note>
        {props.filtering
          ? "No changed scripts match the filter."
          : "No local changes to downloaded scripts."}
      </Note>
    );
  }
  return (
    <ul className="tree" aria-label="Changed scripts">
      {props.items.map((item) => (
        <li key={item.path}>
          <div className="row" title={item.path} onClick={() => props.onOpenChange(item.path)}>
            <span className="row-twistie" />
            <Codicon name="file-code" />
            <span className="row-label">
              {item.name} <span className="tab-count">{item.folder}</span>
            </span>
            <span className="row-actions">
              <ActionButton
                icon="go-to-file"
                label={`Open ${item.path}`}
                onClick={() => props.onOpenFile(item.path)}
              />
              <ActionButton
                icon="discard"
                label={`Discard changes to ${item.path}`}
                onClick={() => props.onDiscard(item.path)}
              />
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
