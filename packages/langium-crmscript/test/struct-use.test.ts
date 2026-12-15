import { beforeAll, describe, expect, it } from "vite-plus/test";
import { AstUtils } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import { isMemberCall } from "../src/generated/ast.js";
import { checkStructUse } from "../src/type-system/struct-use.js";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("type-system/struct-use", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  // The messages for every name that is not after a dot, in order.
  async function messages(source: string): Promise<string[]> {
    const document = await parseInWorkspace(shared, source);
    const found: string[] = [];
    for (const call of AstUtils.streamAst(document.parseResult.value).filter(isMemberCall)) {
      if (!call.previous) {
        checkStructUse(call, (_severity, message) => found.push(message));
      }
    }
    return found;
  }

  it("reports a struct's name used as a value", async () => {
    expect(await messages('struct Car { String brand; }; Car x = Car; Car.brand = "x";')).toEqual([
      "'Car' is a struct, not a value.",
      "'Car' is a struct, not a value.",
    ]);
  });

  it("reports a call to a struct", async () => {
    expect(await messages("struct Car { }; Car();")).toEqual([
      "'Car' is a struct and cannot be called.",
    ]);
  });

  it("accepts this as a value, but not as a call", async () => {
    const source = "struct Car { Car self() { return this; } Void f() { This(); } };";
    expect(await messages(source)).toEqual(["'This' cannot be called."]);
  });

  it("accepts a call to a function that shares its name with a struct", async () => {
    const source = 'struct Car { }; Car Car(String b) { Car c; return c; } Car("Volvo");';
    expect(await messages(source)).toEqual([]);
  });
});
