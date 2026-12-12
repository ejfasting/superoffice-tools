import { describe, expect, it } from "vite-plus/test";
import { parseSignature } from "../src/signature.js";

describe("parseSignature", () => {
  it("reads return type, name and parameters", () => {
    expect(parseSignature("Void addHeader(String name, Byte[] value)")).toEqual({
      returnType: { base: "Void", arrayDepth: 0 },
      name: "addHeader",
      parameters: [
        { type: { base: "String", arrayDepth: 0 }, name: "name" },
        { type: { base: "Byte", arrayDepth: 1 }, name: "value" },
      ],
    });
  });

  it("reads a return type run into the name", () => {
    expect(parseSignature("Byte[]GetStream()")).toMatchObject({
      returnType: { base: "Byte", arrayDepth: 1 },
      name: "GetStream",
    });
  });

  it("keeps the last part of a qualified name", () => {
    expect(parseSignature("Void addAggregateStatLib.addAggregate()").name).toBe("addAggregate");
  });

  it("leaves out what is missing", () => {
    expect(parseSignature("next()").returnType).toBeUndefined();
    expect(parseSignature("String toHex(Integer)").parameters).toEqual([
      { type: { base: "Integer", arrayDepth: 0 }, name: undefined },
    ]);
  });

  it("joins a name split by a space and reads spaced brackets", () => {
    expect(parseSignature("Void f(Integer [] contact Id)").parameters).toEqual([
      { type: { base: "Integer", arrayDepth: 1 }, name: "contactId" },
    ]);
  });

  it("has no parameter list when the text has no parentheses", () => {
    expect(parseSignature("Timer")).toEqual({
      returnType: undefined,
      name: "Timer",
      parameters: undefined,
    });
  });
});
