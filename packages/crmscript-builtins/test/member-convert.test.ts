import { describe, expect, it } from "vite-plus/test";
import { cleanSummary, convertMethod } from "../src/member-convert.js";
import { memberContext, method } from "./helpers/docfx-items.js";

const integer = "CRMScript.Global.Integer";
const string = "CRMScript.Global.String";

describe("convertMethod", () => {
  it("uses the parameters two sources agree on", () => {
    const item = method("X.get(String,Integer)", "String get(String field)", [
      { id: "field", type: string },
      { id: "fieldMask", type: integer },
    ]);
    expect(convertMethod(item, memberContext()).parameters).toEqual([
      { type: "String", name: "field" },
      { type: "Integer", name: "fieldMask" },
    ]);
  });

  it("uses the signature when all three sources disagree", () => {
    const item = method("X.f()", "Void f(Integer[] ids)", [{ id: "ids", type: integer }]);
    expect(convertMethod(item, memberContext()).parameters).toEqual([
      { type: "Integer[]", name: "ids" },
    ]);
  });

  it("takes parameter names from the signature over the parameter list", () => {
    const item = method("X.f(Integer)", "Void f(Integer start)", [{ id: "title", type: integer }]);
    expect(convertMethod(item, memberContext()).parameters).toEqual([
      { type: "Integer", name: "start" },
    ]);
  });

  it("names a parameter by position when no source names it", () => {
    const item = method("X.toHex(Integer)", "String toHex(Integer)");
    expect(convertMethod(item, memberContext()).parameters).toEqual([
      { type: "Integer", name: "p0" },
    ]);
  });

  it("prefers the array when return types differ only in brackets", () => {
    const item = method("X.readBinary()", "Byte readBinary()", [], "CRMScript.Global.Byte[]");
    expect(convertMethod(item, memberContext()).returnType).toBe("Byte[]");
  });

  it("falls back to the uid return type when the signature's is not a class", () => {
    const item = method("X.setCell()", "Vodi setCell()", [], "CRMScript.Global.Void");
    expect(convertMethod(item, memberContext()).returnType).toBe("Void");
  });

  it("records a type no class defines and keeps it as written", () => {
    const context = memberContext();
    const item = method("X.f(NSBinary)", "Void f(NSBinary data)");
    expect(convertMethod(item, context).parameters).toEqual([{ type: "NSBinary", name: "data" }]);
    expect([...context.unresolved]).toEqual(["NSBinary"]);
  });

  it("warns when it overrules a source", () => {
    const context = memberContext();
    convertMethod(
      method("X.f()", "Void f(Integer[] ids)", [{ id: "ids", type: integer }]),
      context,
    );
    expect(context.warnings).toHaveLength(1);
  });
});

describe("cleanSummary", () => {
  it("trims, unescapes quotes and drops empty text", () => {
    expect(cleanSummary("\n Say &quot;hi&quot;.\n")).toBe('Say "hi".');
    expect(cleanSummary("\n\n")).toBeUndefined();
  });
});
