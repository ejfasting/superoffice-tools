import { describe, expect, it } from "vite-plus/test";
import { AstUtils, type AstNode } from "langium";
import {
  isForStatement,
  isFunctionDeclaration,
  isIfStatement,
  isMemberCall,
  isVariableDeclaration,
  type ImplementationModel,
} from "../src/generated/ast.js";
import { isDeclaredBefore } from "../src/type-system/declaration-order.js";
import { parseImplementation } from "./helpers/test-services.js";

async function parse(source: string): Promise<ImplementationModel> {
  return (await parseImplementation(source)).parseResult.value;
}

function lastCall(node: AstNode): AstNode {
  const call = AstUtils.streamAst(node).filter(isMemberCall).toArray().at(-1);
  if (!call) throw new Error("Expected a call.");
  return call;
}

describe("type-system/declaration-order", () => {
  it("sees a declaration from a later element but not from an earlier one", async () => {
    const [before, declaration, after] = (await parse("a = 1; Integer a; a = 2;")).elements;
    expect(isDeclaredBefore(declaration, lastCall(before))).toBe(false);
    expect(isDeclaredBefore(declaration, lastCall(after))).toBe(true);
  });

  it("sees a function from its own body but not a variable from its own value", async () => {
    const [f, a] = (await parse("Integer f() { return f(); } Integer a = a;")).elements;
    if (!isFunctionDeclaration(f) || !isVariableDeclaration(a) || !a.value) {
      throw new Error("Expected a function and a variable.");
    }
    expect(isDeclaredBefore(f, lastCall(f))).toBe(true);
    expect(isDeclaredBefore(a, a.value)).toBe(false);
  });

  it("does not see a variable from its own value in an unbraced branch or a for loop", async () => {
    const [branch, loop] = (await parse("if (true) Integer i = i; for (Integer k = k; ; ) {}"))
      .elements;
    if (!isIfStatement(branch) || !isForStatement(loop) || !loop.counter) {
      throw new Error("Expected an if statement and a for loop.");
    }
    expect(isDeclaredBefore(branch.thenBranch, lastCall(branch.thenBranch))).toBe(false);
    expect(isDeclaredBefore(loop.counter, lastCall(loop.counter))).toBe(false);
  });

  it("does not see an unbraced branch's declaration from the if's condition", async () => {
    const [branch] = (await parse("if (i == 0) Integer i = 1;")).elements;
    if (!isIfStatement(branch)) throw new Error("Expected an if statement.");
    expect(isDeclaredBefore(branch.thenBranch, lastCall(branch.condition))).toBe(false);
  });

  it("sees a declaration from a use nested deep inside a later element", async () => {
    const [declaration, loop] = (await parse("Integer a; while (true) { if (true) { a = 1; } }"))
      .elements;
    expect(isDeclaredBefore(declaration, lastCall(loop))).toBe(true);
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
});
