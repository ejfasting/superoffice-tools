import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { LangiumSharedServices } from "langium/lsp";
import { BuiltinClasses } from "../src/builtin/builtin-classes.js";
import { isForStatement } from "../src/generated/ast.js";
import { forStartProblem, type ForStartProblem } from "../src/type-system/for-loop.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("type-system/for-loop", () => {
  let shared: LangiumSharedServices;
  let builtinClasses: BuiltinClasses;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
    builtinClasses = new BuiltinClasses(shared.workspace.IndexManager);
  });

  async function problem(source: string): Promise<ForStartProblem | undefined> {
    const document = await parseInWorkspace(shared, source);
    const statement = document.parseResult.value.elements.find(isForStatement);
    if (!statement) throw new Error("Expected a for loop.");
    return forStartProblem(statement, {
      cache: new Map(),
      classNamed: (name) => builtinClasses.classNamed(name),
    });
  }

  it("accepts a loop without a start", async () => {
    expect(await problem("for (;;) {}")).toBeUndefined();
  });

  it("accepts an Integer counter, declared or assigned", async () => {
    expect(await problem("for (Integer i = 0; ; ) {}")).toBeUndefined();
    expect(await problem("Integer i; for (i = 0; ; ) {}")).toBeUndefined();
  });

  it("accepts an assignment in parentheses", async () => {
    expect(await problem("Integer i; for ((i = 0); ; ) {}")).toBeUndefined();
  });

  it("reports a declared counter that is not an Integer on its type", async () => {
    const found = await problem("for (Long l = 0L; ; ) {}");
    expect(found?.message).toBe("A for loop counter must be of type 'Integer', not 'Long'.");
    expect(found?.info.property).toBe("type");
  });

  it("reports an assigned counter that is not an Integer on the assigned name", async () => {
    const found = await problem('String s; for (s = "a"; ; ) {}');
    expect(found?.message).toBe("A for loop counter must be of type 'Integer', not 'String'.");
    expect(found?.info.property).toBeUndefined();
  });

  it("does not judge a counter whose name is unknown", async () => {
    expect(await problem("for (x = 0; ; ) {}")).toBeUndefined();
  });

  it("reports a start that is not an '=' assignment", async () => {
    const message = "The start of a for loop must be a declaration or an '=' assignment.";
    for (const start of ["i++", "i + 1", "i += 1"]) {
      expect((await problem(`Integer i; for (${start}; ; ) {}`))?.message).toBe(message);
    }
  });
});
