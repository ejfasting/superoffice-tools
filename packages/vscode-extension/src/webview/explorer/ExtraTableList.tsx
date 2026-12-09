import type { ReactElement } from "react";
import { Note } from "../components/Status";
import type { ExtraTable } from "../../shared/explorer/explorerData";
import { Codicon } from "../components/Codicon";

/** Props for {@link ExtraTableList}. */
export interface ExtraTableListProps {
  readonly tables: readonly ExtraTable[];
  readonly onOpenTable: (name: string) => void;
}

/**
 * The list of extra tables. Selecting one opens its fields in an editor tab.
 * @param props - The tables and the open action.
 * @returns The list element.
 */
export function ExtraTableList({ tables, onOpenTable }: ExtraTableListProps): ReactElement {
  if (tables.length === 0) {
    return <Note>No extra tables match.</Note>;
  }
  return (
    <ul className="tree" aria-label="Extra tables">
      {tables.map((table) => (
        <li key={table.name}>
          <button
            type="button"
            className="row row-button"
            title={`Show the fields of ${table.name}`}
            onClick={() => onOpenTable(table.name)}
          >
            <Codicon name="database" />
            <span className="row-label">{table.name}</span>
            <span className="badge" title={`${table.fields.length} fields`}>
              {table.fields.length}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
