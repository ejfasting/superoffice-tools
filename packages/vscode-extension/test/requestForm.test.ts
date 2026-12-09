import { describe, expect, it } from "vite-plus/test";
import type { ApiParameter } from "@ejfasting/webapi-spec";
import { bodyEditorRows, formatJson, parameterType } from "../src/shared/requestForm";

function param(extra: Partial<ApiParameter>): ApiParameter {
  return { name: "p", in: "query", description: "", required: false, type: "string", ...extra };
}

describe("formatJson", () => {
  it("pretty-prints valid JSON and leaves invalid JSON as typed", () => {
    expect(formatJson('{"a":[1]}')).toBe('{\n  "a": [\n    1\n  ]\n}');
    expect(formatJson("{oops")).toBe("{oops");
  });
});

describe("parameterType", () => {
  it("describes plain, formatted and array types", () => {
    expect(parameterType(param({ type: "string" }))).toBe("string");
    expect(parameterType(param({ type: "integer", format: "int32" }))).toBe("integer (int32)");
    expect(parameterType(param({ type: "array", itemType: "string" }))).toBe("array of string");
    expect(parameterType(param({ type: "array" }))).toBe("array of values");
  });
});

describe("bodyEditorRows", () => {
  it("fits the text within limits", () => {
    expect(bodyEditorRows("")).toBe(6);
    expect(bodyEditorRows("1\n2\n3\n4\n5\n6\n7\n8")).toBe(9);
    expect(bodyEditorRows("\n".repeat(100))).toBe(24);
  });
});
