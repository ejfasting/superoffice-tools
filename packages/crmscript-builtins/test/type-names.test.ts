import { describe, expect, it } from "vite-plus/test";
import { KnownTypes, parseTypeName } from "../src/type-names.js";

describe("parseTypeName", () => {
  it("keeps the last dotted part and the array depth", () => {
    expect(parseTypeName("CRMScript.NetServer.NSLocalizedField[][]")).toEqual({
      base: "NSLocalizedField",
      arrayDepth: 2,
    });
  });

  it("drops a trailing .yml or quote", () => {
    expect(parseTypeName("CRMScript.Global.Date.yml")?.base).toBe("Date");
    expect(parseTypeName('CRMScript.Native.MacroParameter."')?.base).toBe("MacroParameter");
  });

  it("gives undefined for an empty type", () => {
    expect(parseTypeName("")).toBeUndefined();
  });
});

describe("KnownTypes", () => {
  const types = new KnownTypes(["Bool", "Integer"], new Set(["ActivityStatus"]));

  it("matches class names without regard to case", () => {
    expect(types.resolve({ base: "bool", arrayDepth: 0 })).toEqual({ base: "Bool", arrayDepth: 0 });
  });

  it("writes an enum as Integer", () => {
    expect(types.resolve({ base: "ActivityStatus", arrayDepth: 1 })).toEqual({
      base: "Integer",
      arrayDepth: 1,
    });
  });

  it("does not resolve an unknown name", () => {
    expect(types.resolve({ base: "Unknown", arrayDepth: 0 })).toBeUndefined();
  });
});
