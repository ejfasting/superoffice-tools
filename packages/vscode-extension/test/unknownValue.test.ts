import { describe, expect, it } from "vite-plus/test";
import {
  isRecord,
  isStringArray,
  isStringRecord,
  numberField,
  oneOf,
  parseStringRecord,
  stringField,
} from "../src/shared/unknownValue";

describe("isRecord", () => {
  it.each([
    [{}, true],
    [[], false],
    [null, false],
    ["text", false],
  ])("%o → %s", (value, expected) => {
    expect(isRecord(value)).toBe(expected);
  });
});

describe("stringField and numberField", () => {
  it("read a field only when it has the right type", () => {
    const value: unknown = { name: "a", count: 2 };
    expect(stringField(value, "name")).toBe("a");
    expect(stringField(value, "count")).toBeUndefined();
    expect(numberField(value, "count")).toBe(2);
    expect(numberField("text", "length")).toBeUndefined();
  });
});

describe("parseStringRecord", () => {
  it("keeps string fields and ignores invalid JSON", () => {
    expect(parseStringRecord('{"/a.crmscript":"sha","n":1}')).toEqual({ "/a.crmscript": "sha" });
    expect(parseStringRecord("[1]")).toEqual({});
    expect(parseStringRecord("not json")).toEqual({});
  });
});

describe("isStringArray and isStringRecord", () => {
  it("accept only strings inside", () => {
    expect(isStringArray(["a", "b"])).toBe(true);
    expect(isStringArray(["a", 1])).toBe(false);
    expect(isStringArray({})).toBe(false);
    expect(isStringRecord({ a: "x" })).toBe(true);
    expect(isStringRecord({ a: null })).toBe(false);
    expect(isStringRecord(["x"])).toBe(false);
  });
});

describe("oneOf", () => {
  it("accepts exactly the listed values", () => {
    const isTab = oneOf(["body", "raw"]);
    expect(isTab("raw")).toBe(true);
    expect(isTab("headers")).toBe(false);
    expect(isTab(null)).toBe(false);
  });
});
