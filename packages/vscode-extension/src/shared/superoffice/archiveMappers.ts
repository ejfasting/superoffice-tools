import type { ArchiveListItem } from "@superoffice/webapi";
import { parseEncodedInt } from "./encodedValue";
import type { ExtraField, ExtraFieldType, ExtraTable, ScriptInfo } from "../explorer/explorerData";
import { extraFieldTypeName } from "./extraFieldTypes";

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
    hierarchyId: archiveInt(columnValue(item, "hierarchyId")),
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
      type: toExtraFieldType(columnValue(item, EXTRA_FIELD_TYPE)),
      description: columnValue(item, EXTRA_FIELD_DESCRIPTION),
    });
  }
  return [...tables].map(([name, fields]) => ({ name, fields }));
}

/**
 * Decodes the `extra_fields.type` column, which the archive returns encoded (for example `[I:4]`).
 * A plain integer such as `4` is accepted too.
 * @param raw - The column's display value.
 * @returns The type code and its display name.
 */
export function toExtraFieldType(raw: string): ExtraFieldType {
  const code = archiveInt(raw);
  return { code, name: code === undefined && raw !== "" ? raw : extraFieldTypeName(code) };
}

/**
 * Reads an integer column, which the archive may return encoded (`[I:4]`) or plain (`4`).
 * @param raw - The column's display value.
 * @returns The integer, or `undefined` when the value is not one.
 */
function archiveInt(raw: string): number | undefined {
  return parseEncodedInt(raw) ?? (/^\d+$/.test(raw) ? Number(raw) : undefined);
}
