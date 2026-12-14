import { beforeAll, describe, expect, it } from "vite-plus/test";
import {
  SemanticTokensDecoder,
  type LangiumServices,
  type LangiumSharedServices,
} from "langium/lsp";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

interface Highlighted {
  readonly text: string;
  readonly type: string;
}

describe("CrmscriptSemanticTokenProvider", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  async function highlight(source: string): Promise<Highlighted[]> {
    const document = await parseInWorkspace(shared, source);
    // The cast is safe because every registered language comes from `createCrmscriptServices`,
    // which builds full LSP services.
    const services = shared.ServiceRegistry.getServices(document.uri) as LangiumServices;
    const provider = services.lsp.SemanticTokenProvider;
    if (!provider) throw new Error("Expected a semantic token provider.");
    const tokens = await provider.semanticHighlight(document, {
      textDocument: { uri: document.uri.toString() },
    });
    return SemanticTokensDecoder.decode(tokens, provider.tokenTypes, document).map((token) => ({
      text: token.text,
      type: String(token.tokenType),
    }));
  }

  it("colours declared types as classes", async () => {
    const tokens = await highlight("String s;\nInteger count(String name) { return 1; }");
    expect(tokens).toContainEqual({ text: "String", type: "class" });
    expect(tokens.filter((token) => token.type === "class").map((token) => token.text)).toEqual([
      "String",
      "Integer",
      "String",
    ]);
  });

  it("colours declared names as variable, parameter and function", async () => {
    const tokens = await highlight("Integer f(String p) { return 1; }\nInteger v = 1;");
    expect(tokens).toContainEqual({ text: "f", type: "function" });
    expect(tokens).toContainEqual({ text: "p", type: "parameter" });
    expect(tokens).toContainEqual({ text: "v", type: "variable" });
  });

  it("colours a call by what it links to", async () => {
    const tokens = await highlight(
      [
        "Time t;",
        "t.toString();",
        "Integer helper() { return 1; }",
        "helper();",
        "String s;",
        "s.getLength();",
        "getCurrentDate();",
      ].join("\n"),
    );
    expect(tokens).toContainEqual({ text: "toString", type: "method" });
    expect(tokens).toContainEqual({ text: "helper", type: "function" });
    expect(tokens).toContainEqual({ text: "getCurrentDate", type: "function" });
    expect(tokens.filter((token) => token.text === "t" && token.type === "variable")).toHaveLength(
      2,
    );
  });

  it("colours an enum and its member", async () => {
    const tokens = await highlight("Integer i = NSActivityStatus.Completed;");
    expect(tokens).toContainEqual({ text: "NSActivityStatus", type: "enum" });
    expect(tokens).toContainEqual({ text: "Completed", type: "enumMember" });
  });

  it("colours numbers and operators", async () => {
    const tokens = await highlight("Integer i = 1 + 2;\ni++;\nBool b = !(i < 3);");
    expect(tokens.filter((token) => token.type === "number").map((t) => t.text)).toEqual([
      "1",
      "2",
      "3",
    ]);
    expect(tokens.filter((token) => token.type === "operator").map((t) => t.text)).toEqual([
      "=",
      "+",
      "++",
      "=",
      "!",
      "<",
    ]);
  });

  it("leaves a name that does not link and `this` uncoloured", async () => {
    const tokens = await highlight("missing(); this;");
    expect(tokens).toEqual([]);
  });
});
