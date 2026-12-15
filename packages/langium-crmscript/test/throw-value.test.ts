import { beforeAll, describe, expect, it } from "vite-plus/test";
import { AstUtils } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import { isThrowStatement } from "../src/generated/ast.js";
import { checkThrowType } from "../src/type-system/throw-value.js";
import { createInferenceContext } from "./helpers/inference-context.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("type-system/throw-value", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  async function messages(source: string): Promise<string[]> {
    const document = await parseInWorkspace(shared, source);
    const statement = AstUtils.streamAst(document.parseResult.value).find(isThrowStatement);
    if (!statement) throw new Error("Expected a throw statement.");
    const found: string[] = [];
    checkThrowType(statement, createInferenceContext(shared), (_severity, message) =>
      found.push(message),
    );
    return found;
  }

  it("accepts a String literal", async () => {
    expect(await messages('throw "x";')).toEqual([]);
  });

  it("accepts a String expression", async () => {
    expect(await messages('String s; throw s + "x";')).toEqual([]);
  });

  it("reports an Integer", async () => {
    expect(await messages("throw 1;")).toEqual([
      "A throw needs a String, not a value of type 'Integer'.",
    ]);
  });

  it("reports nil", async () => {
    expect(await messages("throw nil;")).toEqual([
      "A throw needs a String, not a value of type 'nil'.",
    ]);
  });

  it("reports a String array", async () => {
    expect(await messages("String[] a; throw a;")).toEqual([
      "A throw needs a String, not a value of type 'String[]'.",
    ]);
  });

  it("does not report a value whose type could not be inferred", async () => {
    expect(await messages("throw missing;")).toEqual([]);
  });
});
