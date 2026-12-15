import { beforeAll, describe, expect, it } from "vite-plus/test";
import { AstUtils } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import { isForeachStatement } from "../src/generated/ast.js";
import { checkForeachTypes } from "../src/type-system/foreach-loop.js";
import { createInferenceContext } from "./helpers/inference-context.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("type-system/foreach-loop", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  async function messages(source: string): Promise<string[]> {
    const document = await parseInWorkspace(shared, source);
    const statement = AstUtils.streamAst(document.parseResult.value).find(isForeachStatement);
    if (!statement) throw new Error("Expected a foreach loop.");
    const found: string[] = [];
    checkForeachTypes(statement, createInferenceContext(shared), (_severity, message) =>
      found.push(message),
    );
    return found;
  }

  it("accepts an element of the variable's type", async () => {
    expect(await messages("String[] a; foreach (String s in a) { }")).toEqual([]);
  });

  it("accepts an Integer element in an Integer variable", async () => {
    expect(await messages("Integer[] a; foreach (Integer i in a) { }")).toEqual([]);
  });

  it("reports a function used as the collection", async () => {
    expect(await messages("Void f() { } foreach (String s in f) { }")).toEqual([
      "A foreach loop needs a one-dimensional array, not a value of type '() => Void'.",
    ]);
  });

  it("does not report a collection whose type could not be inferred", async () => {
    expect(await messages("foreach (String s in missing) { }")).toEqual([]);
  });

  it("reports a two-dimensional array", async () => {
    expect(await messages("String[][] g; foreach (String s in g) { }")).toEqual([
      "A foreach loop needs a one-dimensional array, not a value of type 'String[][]'.",
    ]);
  });

  it("reports a collection that is not an array", async () => {
    expect(await messages("Integer n; foreach (Integer i in n) { }")).toEqual([
      "A foreach loop needs a one-dimensional array, not a value of type 'Integer'.",
    ]);
  });

  it("reports an element that does not fit the variable", async () => {
    expect(await messages("String[] a; foreach (Integer i in a) { }")).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("accepts any element in a Generic variable", async () => {
    expect(await messages("String[] a; foreach (Generic g in a) { }")).toEqual([]);
  });
});
