import { describe, expect, it } from "vite-plus/test";
import type { ArchiveListItem } from "@superoffice/webapi";
import {
  groupExtraTables,
  toExtraFieldType,
  toScriptInfo,
  toScriptInfos,
} from "../src/shared/superoffice/archiveMappers";

function row(primaryKey: number | undefined, columns: Record<string, string>): ArchiveListItem {
  const columnData: Record<string, { displayValue: string }> = {};
  for (const [name, displayValue] of Object.entries(columns)) {
    columnData[name] = { displayValue };
  }
  return { primaryKey, columnData } as ArchiveListItem;
}

const TABLE = "extra_tables.table_name";
const FIELD = "extra_tables.(extra_fields->extra_table).field_name";
const TYPE = "extra_tables.(extra_fields->extra_table).type";
const DESCRIPTION = "extra_tables.(extra_fields->extra_table).description";

describe("toScriptInfo", () => {
  it("reads the script columns", () => {
    const script = toScriptInfo(
      row(7, { name: "SendMail", path: "Customer", includeId: "send_mail", ejscriptId: "7" }),
    );
    expect(script).toEqual({
      primaryKey: 7,
      name: "SendMail",
      path: "Customer",
      includeId: "send_mail",
      ejscriptId: "7",
      hierarchyId: undefined,
      columns: { name: "SendMail", path: "Customer", includeId: "send_mail", ejscriptId: "7" },
    });
  });

  it("reads the folder ID whether it is encoded or plain", () => {
    expect(toScriptInfo(row(1, { hierarchyId: "[I:12]" }))?.hierarchyId).toBe(12);
    expect(toScriptInfo(row(1, { hierarchyId: "12" }))?.hierarchyId).toBe(12);
    expect(toScriptInfo(row(1, { hierarchyId: "" }))?.hierarchyId).toBeUndefined();
  });

  it("falls back for missing columns and skips rows without a primary key", () => {
    expect(toScriptInfo(row(3, {}))).toMatchObject({ name: "Unknown", path: "", includeId: "" });
    expect(toScriptInfos([row(undefined, { name: "x" }), row(0, {}), row(1, {})])).toHaveLength(1);
  });
});

describe("groupExtraTables", () => {
  it("groups field rows by table, keeping first-seen order", () => {
    const tables = groupExtraTables([
      row(1, { [TABLE]: "y_car", [FIELD]: "x_brand", [TYPE]: "[I:10]", [DESCRIPTION]: "Brand" }),
      row(2, { [TABLE]: "y_boat", [FIELD]: "x_length", [TYPE]: "[I:1]" }),
      row(3, { [TABLE]: "y_car", [FIELD]: "x_year", [TYPE]: "[I:1]", [DESCRIPTION]: "" }),
      row(4, { [FIELD]: "orphan" }),
      row(5, { [TABLE]: "y_empty" }),
    ]);
    expect(tables).toEqual([
      {
        name: "y_car",
        fields: [
          { name: "x_brand", type: { code: 10, name: "Text (short)" }, description: "Brand" },
          { name: "x_year", type: { code: 1, name: "Integer" }, description: "" },
        ],
      },
      {
        name: "y_boat",
        fields: [{ name: "x_length", type: { code: 1, name: "Integer" }, description: "" }],
      },
      { name: "y_empty", fields: [] },
    ]);
  });
});

describe("toExtraFieldType", () => {
  it("decodes the type code and names it", () => {
    expect(toExtraFieldType("[I:4]")).toEqual({ code: 4, name: "DateTime" });
    expect(toExtraFieldType("[I:99]")).toEqual({ code: 99, name: "Unknown (99)" });
  });

  it("accepts a plain integer code", () => {
    expect(toExtraFieldType("4")).toEqual({ code: 4, name: "DateTime" });
  });

  it("keeps undecodable text as the name", () => {
    expect(toExtraFieldType("String")).toEqual({ code: undefined, name: "String" });
    expect(toExtraFieldType("")).toEqual({ code: undefined, name: "Unknown" });
  });
});
