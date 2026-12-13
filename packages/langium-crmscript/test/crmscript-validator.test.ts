import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { LangiumSharedServices } from "langium/lsp";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("CrmscriptValidator", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  async function errors(source: string): Promise<string[]> {
    const document = await parseInWorkspace(shared, source, { validation: true });
    return (document.diagnostics ?? [])
      .filter((diagnostic) => diagnostic.severity === 1)
      .map((diagnostic) =>
        typeof diagnostic.message === "string" ? diagnostic.message : diagnostic.message.value,
      );
  }

  it("reports assigning a value of a different basic type", async () => {
    expect(await errors('Integer i; i = "x";')).toEqual([
      "BinaryExpression: Type 'String' is not assignable to type 'Integer'.",
    ]);
  });

  it("reports assigning an Integer to a Float", async () => {
    expect(await errors("Float f; f = 2;")).toEqual([
      "BinaryExpression: Type 'Integer' is not assignable to type 'Float'.",
    ]);
  });

  it("accepts assigning a whole-valued decimal literal to a Float", async () => {
    expect(await errors("Float f; f = 2.0;")).toEqual([]);
  });

  it("accepts assigning a negated Long literal to a Long", async () => {
    expect(await errors("Long n; n = -5L;")).toEqual([]);
  });

  it("accepts assigning a value of the same type", async () => {
    expect(await errors('String s; s = "a"; Float f; f = 2.5;')).toEqual([]);
  });

  it("accepts assigning nil to a class", async () => {
    expect(await errors("Company c; c = nil;")).toEqual([]);
  });

  it("accepts assigning an array method result to an array of the same class", async () => {
    expect(await errors('String s; String[] parts; parts = s.split(",");')).toEqual([]);
  });

  it("accepts assigning a global function's result to a variable of its return type", async () => {
    expect(await errors("DateTime d; d = getCurrentDateTime();")).toEqual([]);
  });

  it("accepts assigning an array element to a variable of the element's class", async () => {
    expect(await errors("String[] p; String x; x = p[0];")).toEqual([]);
  });

  it("reports assigning a two-dimensional array to a one-dimensional one", async () => {
    expect(await errors("String[][] grid; String[] row; row = grid;")).toEqual([
      "BinaryExpression: Type 'String[][]' is not assignable to type 'String[]'.",
    ]);
  });

  it("does not check operators other than assignment", async () => {
    expect(await errors("String s; s + 1; Company c; Ticket t; c == t;")).toEqual([]);
  });
});
