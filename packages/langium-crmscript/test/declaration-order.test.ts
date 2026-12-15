import { describe, expect, it } from "vite-plus/test";
import { AstUtils, type AstNode } from "langium";
import {
  isForStatement,
  isForeachStatement,
  isFunctionDeclaration,
  isIfStatement,
  isMemberCall,
  isStruct,
  isVariableDeclaration,
  type ForeachStatement,
  type ImplementationModel,
} from "../src/generated/ast.js";
import { isDeclaredBefore } from "../src/declaration-order.js";
import { parseImplementation } from "./helpers/test-services.js";

async function parse(source: string): Promise<ImplementationModel> {
  return (await parseImplementation(source)).parseResult.value;
}

function lastCall(node: AstNode): AstNode {
  const call = AstUtils.streamAst(node).filter(isMemberCall).toArray().at(-1);
  if (!call) throw new Error("Expected a call.");
  return call;
}

describe("declaration-order", () => {
  it("does not see a variable from its own value", async () => {
    const source = "Integer a = a; if (true) Integer i = i; for (Integer k = k; ; ) {}";
    const [a, branch, loop] = (await parse(source)).elements;
    if (
      !isVariableDeclaration(a) ||
      !isIfStatement(branch) ||
      !isForStatement(loop) ||
      !loop.counter
    ) {
      throw new Error("Expected a variable, an if statement and a for loop.");
    }
    expect(isDeclaredBefore(a, lastCall(a))).toBe(false);
    expect(isDeclaredBefore(branch.thenBranch, lastCall(branch.thenBranch))).toBe(false);
    expect(isDeclaredBefore(loop.counter, lastCall(loop.counter))).toBe(false);
  });

  it("does not see an unbraced branch's declaration from the if's condition", async () => {
    const [branch] = (await parse("if (i == 0) Integer i = 1;")).elements;
    if (!isIfStatement(branch)) throw new Error("Expected an if statement.");
    expect(isDeclaredBefore(branch.thenBranch, lastCall(branch.condition))).toBe(false);
  });

  it("ignores order for a parameter and a for loop's counter", async () => {
    const [f, loop] = (
      await parse("Integer f(Integer p) { return p; } for (Integer i = 0; i < 2; i++) {}")
    ).elements;
    if (!isFunctionDeclaration(f) || !isForStatement(loop) || !loop.counter) {
      throw new Error("Expected a function and a for loop.");
    }
    expect(isDeclaredBefore(f.parameters[0], f)).toBe(true);
    expect(isDeclaredBefore(loop.counter, loop)).toBe(true);
  });

  describe("a foreach loop's variable", () => {
    async function loopAndVariable(source: string): Promise<{
      variable: AstNode;
      loop: ForeachStatement;
      model: ImplementationModel;
    }> {
      const model = await parse(source);
      const loop = model.elements.find(isForeachStatement);
      if (!loop) throw new Error("Expected a foreach loop.");
      return { variable: loop.variable, loop, model };
    }

    it("is visible in the body", async () => {
      const { variable, loop } = await loopAndVariable("foreach (String s in a) { s; }");
      expect(isDeclaredBefore(variable, lastCall(loop.body))).toBe(true);
    });

    it("is not visible in the collection", async () => {
      const { variable, loop } = await loopAndVariable("foreach (String s in s) { }");
      expect(isDeclaredBefore(variable, lastCall(loop.collection))).toBe(false);
    });

    it("is not visible after the loop", async () => {
      const { variable, model } = await loopAndVariable("foreach (String s in a) { } s;");
      expect(isDeclaredBefore(variable, lastCall(model))).toBe(false);
    });
  });

  it("sees a struct member only after it in the struct, and the struct in its own members", async () => {
    const [struct] = (await parse("struct S { Void a() { b(); } Void b() { a(); } };")).elements;
    if (!isStruct(struct)) throw new Error("Expected a struct.");
    const [a, b] = struct.members;
    expect(isDeclaredBefore(b, lastCall(a))).toBe(false);
    expect(isDeclaredBefore(a, lastCall(b))).toBe(true);
    expect(isDeclaredBefore(struct, lastCall(a))).toBe(true);
  });
});
