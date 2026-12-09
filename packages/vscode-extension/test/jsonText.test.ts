import { describe, expect, it } from "vite-plus/test";
import { indentJson } from "../src/shared/webapiTester/jsonText";

describe("indentJson", () => {
  it("indents like JSON.stringify with two spaces", () => {
    const value = { a: [1, { b: null, c: [] }], d: {}, e: "x", f: true };
    expect(indentJson(JSON.stringify(value))).toBe(JSON.stringify(value, null, 2));
  });

  it("re-indents text that is already formatted", () => {
    expect(indentJson('{\n\t"a" :  [ 1 ,2 ]\r\n}')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}');
  });

  it("keeps numbers, escapes, spaces in strings and duplicate keys as written", () => {
    expect(indentJson('{"n":1e3,"s":"a, b: {\\"c\\"} \\\\","n":-0.10}')).toBe(
      '{\n  "n": 1e3,\n  "s": "a, b: {\\"c\\"} \\\\",\n  "n": -0.10\n}',
    );
  });

  it("leaves a top-level scalar alone", () => {
    expect(indentJson(' "x" ')).toBe('"x"');
    expect(indentJson("9007199254740993")).toBe("9007199254740993");
  });
});
