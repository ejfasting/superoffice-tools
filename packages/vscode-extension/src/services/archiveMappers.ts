import type { ArchiveListItem } from "@superoffice/webapi";
import type { ExtraField, ExtraTable, ScriptInfo } from "../shared/explorerData";

const EXTRA_TABLE_NAME = "extra_tables.table_name";
const EXTRA_FIELD_NAME = "extra_tables.(extra_fields->extra_table).field_name";
const EXTRA_FIELD_TYPE = "extra_tables.(extra_fields->extra_table).type";
const EXTRA_FIELD_DESCRIPTION = "extra_tables.(extra_fields->extra_table).description";

/**
 * Reads the display value of an archive column.
 * @param item - The archive row.
 * @param column - The column name.
 * @returns The display value, or an empty string when the column is missing.
 */
export function columnValue(item: ArchiveListItem, column: string): string {
  return item.columnData?.[column]?.displayValue ?? "";
}

/**
 * Converts a row from the `crmscripts` archive into a script.
 * @param item - The archive row.
 * @returns The script, or `undefined` when the row has no primary key.
 */
export function toScriptInfo(item: ArchiveListItem): ScriptInfo | undefined {
  if (!item.primaryKey) {
    return undefined;
  }
  const columns: Record<string, string> = {};
  for (const [name, data] of Object.entries(item.columnData ?? {})) {
    columns[name] = data?.displayValue ?? "";
  }
  return {
    primaryKey: item.primaryKey,
    name: columnValue(item, "name") || "Unknown",
    path: columnValue(item, "path"),
    includeId: columnValue(item, "includeId"),
    ejscriptId: columnValue(item, "ejscriptId"),
    columns,
  };
}

/**
 * Converts rows from the `crmscripts` archive into scripts, skipping rows without a primary key.
 * @param items - The archive rows.
 * @returns The scripts.
 */
export function toScriptInfos(items: readonly ArchiveListItem[]): ScriptInfo[] {
  return items.flatMap((item) => {
    const script = toScriptInfo(item);
    return script ? [script] : [];
  });
}

/**
 * Groups rows from the `extra_tables` archive (one row per field) into tables.
 * Rows without a table name are skipped. Tables keep the order in which they first appear.
 * @param items - The archive rows.
 * @returns The tables with their fields.
 */
export function groupExtraTables(items: readonly ArchiveListItem[]): ExtraTable[] {
  const tables = new Map<string, ExtraField[]>();
  for (const item of items) {
    const tableName = columnValue(item, EXTRA_TABLE_NAME);
    if (!tableName) {
      continue;
    }
    const fields = tables.get(tableName) ?? [];
    tables.set(tableName, fields);

    const fieldName = columnValue(item, EXTRA_FIELD_NAME);
    if (!fieldName) {
      continue;
    }
    fields.push({
      name: fieldName,
      type: columnValue(item, EXTRA_FIELD_TYPE),
      description: columnValue(item, EXTRA_FIELD_DESCRIPTION),
    });
  }
  return [...tables].map(([name, fields]) => ({ name, fields }));
}
