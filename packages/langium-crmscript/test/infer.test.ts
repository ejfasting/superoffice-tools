import { beforeAll, describe, expect, it } from "vite-plus/test";
import { UriUtils } from "langium";
import type { LangiumSharedServices } from "langium/lsp";
import {
  isBinaryExpression,
  isBooleanExpression,
  isFunctionDeclaration,
  isNumberExpression,
  isReturnStatement,
  isStringExpression,
  isUnaryExpression,
  isVariableDeclaration,
  type Expression,
  type FunctionDeclaration,
  type ImplementationModel,
  type VariableDeclaration,
} from "../src/generated/ast.js";
import { isClassType, typeToString } from "../src/type-system/descriptions.js";
import { inferType } from "../src/type-system/infer.js";
import {
  createMemoryWorkspace,
  MEMORY_WORKSPACE_ROOT as ROOT,
} from "./helpers/memory-workspace.js";
import { parseImplementation } from "./helpers/test-services.js";

async function parseSingleExpression(source: string): Promise<Expression> {
  const document = await parseImplementation(source);
  const [statement] = document.parseResult.value.statements;
  return statement as Expression;
}

describe("type-system/infer", () => {
  it("infers primitive literal expressions", async () => {
    const stringExpression = await parseSingleExpression('"hello";');
    const integerExpression = await parseSingleExpression("1;");
    const floatExpression = await parseSingleExpression("1.5;");
    const booleanExpression = await parseSingleExpression("true;");

    expect(isStringExpression(stringExpression)).toBe(true);
    expect(isNumberExpression(integerExpression)).toBe(true);
    expect(isNumberExpression(floatExpression)).toBe(true);
    expect(isBooleanExpression(booleanExpression)).toBe(true);
    expect(inferType(stringExpression, new Map()).$type).toBe("String");
    expect(inferType(integerExpression, new Map()).$type).toBe("Integer");
    expect(inferType(floatExpression, new Map()).$type).toBe("Float");
    expect(inferType(booleanExpression, new Map()).$type).toBe("Bool");
  });

  it("infers binary operator result types", async () => {
    const addExpression = await parseSingleExpression('1 + "a";');
    const compareExpression = await parseSingleExpression("1 < 2;");

    expect(isBinaryExpression(addExpression)).toBe(true);
    expect(isBinaryExpression(compareExpression)).toBe(true);
    expect(inferType(addExpression, new Map()).$type).toBe("String");
    expect(inferType(compareExpression, new Map()).$type).toBe("Bool");
  });

  it("infers unary expression result types", async () => {
    const bangExpression = await parseSingleExpression("!true;");
    const minusExpression = await parseSingleExpression("-1;");

    expect(isUnaryExpression(bangExpression)).toBe(true);
    expect(isUnaryExpression(minusExpression)).toBe(true);
    expect(inferType(bangExpression, new Map()).$type).toBe("Bool");
    expect(inferType(minusExpression, new Map()).$type).toBe("Integer");
  });

  describe("with built-in classes linked", () => {
    let shared: LangiumSharedServices;
    let documentCounter = 0;

    beforeAll(async () => {
      ({ shared } = await createMemoryWorkspace());
    });

    async function parseLinked(source: string): Promise<ImplementationModel> {
      const uri = UriUtils.joinPath(ROOT, `infer-${documentCounter++}.crmscript`);
      const document = shared.workspace.LangiumDocumentFactory.fromString<ImplementationModel>(
        source,
        uri,
      );
      shared.workspace.LangiumDocuments.addDocument(document);
      await shared.workspace.DocumentBuilder.build([document]);
      return document.parseResult.value;
    }

    async function parseFunction(source: string): Promise<FunctionDeclaration> {
      const [declaration] = (await parseLinked(source)).types;
      if (!isFunctionDeclaration(declaration)) throw new Error("Expected a function declaration.");
      return declaration;
    }

    async function parseVariable(source: string): Promise<VariableDeclaration> {
      const [declaration] = (await parseLinked(source)).types;
      if (!isVariableDeclaration(declaration)) throw new Error("Expected a variable declaration.");
      return declaration;
    }

    it("uses declared parameter types when inferring function signatures", async () => {
      const declaration = await parseFunction("Integer count(String text, Bool strict) { }");

      expect(typeToString(inferType(declaration, new Map()))).toBe(
        "(text: String, strict: Bool) => Integer",
      );
    });

    it("infers a parameter as its declared class", async () => {
      const declaration = await parseFunction("Integer count(String text) { }");

      expect(typeToString(inferType(declaration.parameters[0], new Map()))).toBe("String");
    });

    it("infers a typed variable declaration as its declared class", async () => {
      const declaration = await parseVariable("Integer x = 1;");

      const type = inferType(declaration, new Map());
      expect(isClassType(type)).toBe(true);
      expect(typeToString(type)).toBe("Integer");
    });

    it("infers a typed array declaration as an array of its class", async () => {
      const declaration = await parseVariable("String[] names;");

      const type = inferType(declaration, new Map());
      expect(isClassType(type) && type.isArray).toBe(true);
      expect(typeToString(type)).toBe("String");
    });

    it("infers a bare return statement as void", async () => {
      const declaration = await parseFunction("Void stop() { return; }");
      const [statement] = declaration.body.statements;

      expect(isReturnStatement(statement)).toBe(true);
      expect(inferType(statement, new Map()).$type).toBe("void");
    });
  });
});
