import type { ReactElement, ReactNode } from "react";

/** A column of a {@link DataTable}. */
export interface Column<Row> {
  readonly header: string;
  readonly cell: (row: Row) => ReactNode;
  readonly className?: string;
  /** Tooltip for the cell. */
  readonly title?: (row: Row) => string | undefined;
}

/** Props for {@link DataTable}. */
export interface DataTableProps<Row> {
  readonly columns: readonly Column<Row>[];
  readonly rows: readonly Row[];
  /** A key for each row; the index is fine when rows are never reordered. */
  readonly rowKey: (row: Row, index: number) => string | number;
  readonly className?: string;
}

/**
 * A table with a header row and one row per item.
 * @param props - The columns, rows and row keys.
 * @returns The table element.
 */
export function DataTable<Row>({
  columns,
  rows,
  rowKey,
  className,
}: DataTableProps<Row>): ReactElement {
  return (
    <table className={className === undefined ? "grid" : `grid ${className}`}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column.header} scope="col">
              {column.header}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={rowKey(row, index)}>
            {columns.map((column) => (
              <td key={column.header} className={column.className} title={column.title?.(row)}>
                {column.cell(row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
