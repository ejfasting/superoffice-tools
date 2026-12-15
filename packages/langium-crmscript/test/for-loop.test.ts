import { beforeAll, describe, expect, it } from "vite-plus/test";
import { AstUtils } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import { BuiltinClasses } from "../src/builtin/builtin-classes.js";
import { isForStatement } from "../src/generated/ast.js";
import { forStartDiagnostic, type ForStartDiagnostic } from "../src/type-system/for-loop.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("type-system/for-loop", () => {
  let shared: LangiumSharedServices;
  let builtinClasses: BuiltinClasses;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
    builtinClasses = new BuiltinClasses(shared.workspace.IndexManager);
  });

  async function diagnostic(source: string): Promise<ForStartDiagnostic | undefined> {
    const document = await parseInWorkspace(shared, source);
    const statement = AstUtils.streamAst(document.parseResult.value).find(isForStatement);
    if (!statement) throw new Error("Expected a for loop.");
    return forStartDiagnostic(statement, {
      cache: new Map(),
      classNamed: (name) => builtinClasses.classNamed(name),
    });
  }

  it("accepts a loop without a start", async () => {
    expect(await diagnostic("for (;;) {}")).toBeUndefined();
  });

  it("accepts an Integer counter, declared or assigned", async () => {
    expect(await diagnostic("for (Integer i = 0; ; ) {}")).toBeUndefined();
    expect(await diagnostic("Integer i; for (i = 0; ; ) {}")).toBeUndefined();
  });

  it("accepts an assignment in parentheses", async () => {
    expect(await diagnostic("Integer i; for ((i = 0); ; ) {}")).toBeUndefined();
  });

  it("reports a declared counter that is not an Integer on its type", async () => {
    const found = await diagnostic("for (Long l = 0L; ; ) {}");
    expect(found?.message).toBe("A for loop counter must be of type 'Integer', not 'Long'.");
    expect(found?.info.property).toBe("type");
  });

  it("reports an assigned counter that is not an Integer on the assigned name", async () => {
    const found = await diagnostic('String s; for (s = "a"; ; ) {}');
    expect(found?.message).toBe("A for loop counter must be of type 'Integer', not 'String'.");
    expect(found?.info.property).toBeUndefined();
  });

  it("does not judge a counter whose name is unknown", async () => {
    expect(await diagnostic("for (x = 0; ; ) {}")).toBeUndefined();
  });

  it("accepts a parameter as the counter", async () => {
    expect(
      await diagnostic("Integer f(Integer p) { for (p = 0; ; ) {} return p; }"),
    ).toBeUndefined();
  });

  it("reports a counter that is not a variable", async () => {
    const sources = [
      "Integer[] a; for (a[0] = 1; ; ) {}",
      "Integer f() { return 1; } for (f = 1; ; ) {}",
      "Integer f() { return 1; } for (f() = 1; ; ) {}",
      "Company c; for (c.id = 1; ; ) {}",
      "for (1 = 1; ; ) {}",
    ];
    for (const source of sources) {
      expect((await diagnostic(source))?.message).toBe(
        "The counter of a for loop must be a variable.",
      );
    }
  });

  it("reports a start that is not an '=' assignment", async () => {
    const message = "The start of a for loop must be a declaration or an '=' assignment.";
    for (const start of ["i++", "i + 1", "i += 1"]) {
      expect((await diagnostic(`Integer i; for (${start}; ; ) {}`))?.message).toBe(message);
    }
  });
});
