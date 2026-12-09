import { describe, expect, it } from "vite-plus/test";
import type { ApiParameter } from "@ejfasting/webapi-spec";
import { formatJson, parameterType } from "../src/shared/webapiTester/requestForm";

function param(extra: Partial<ApiParameter>): ApiParameter {
  return { name: "p", in: "query", description: "", required: false, type: "string", ...extra };
}

describe("formatJson", () => {
  it("pretty-prints valid JSON and leaves invalid JSON as typed", () => {
    expect(formatJson('{"a":[1]}')).toBe('{\n  "a": [\n    1\n  ]\n}');
    expect(formatJson("{oops")).toBe("{oops");
  });

  it("keeps numbers exactly as typed", () => {
    expect(formatJson('{"Id":9007199254740993,"Rate":1.50}')).toBe(
      '{\n  "Id": 9007199254740993,\n  "Rate": 1.50\n}',
    );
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
