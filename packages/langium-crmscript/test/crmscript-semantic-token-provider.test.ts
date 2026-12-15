import { beforeAll, describe, expect, it } from "vite-plus/test";
import {
  SemanticTokensDecoder,
  type LangiumServices,
  type LangiumSharedServices,
} from "langium/lsp";
import { Cancellation, UriUtils, type LangiumDocument } from "langium";
import { INCLUDE_MAPPING_PATH } from "../src/includes/workspace-include-host.js";
import {
  createMemoryWorkspace,
  MEMORY_WORKSPACE_ROOT as ROOT,
  parseInWorkspace,
} from "./helpers/memory-workspace.js";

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
    return tokensOf(shared, await parseInWorkspace(shared, source));
  }

  async function tokensOf(
    workspace: LangiumSharedServices,
    document: LangiumDocument,
  ): Promise<Highlighted[]> {
    // The cast is safe because every registered language comes from `createCrmscriptServices`,
    // which builds full LSP services.
    const services = workspace.ServiceRegistry.getServices(document.uri) as LangiumServices;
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

  it("colours a struct's name and its uses as a type as struct", async () => {
    const tokens = await highlight(
      "struct Car { String brand; };\nCar c;\nCar f(Car p) { return p; }",
    );
    expect(tokens.filter((token) => token.text === "Car").map((token) => token.type)).toEqual([
      "struct",
      "struct",
      "struct",
      "struct",
    ]);
  });

  it("colours a struct's fields as properties and its methods as methods, and leaves this", async () => {
    const tokens = await highlight(
      "struct Car { String brand; Void p() { this.brand; This.p(); } };",
    );
    expect(tokens.filter((token) => token.text === "brand").map((token) => token.type)).toEqual([
      "property",
      "property",
    ]);
    expect(tokens.filter((token) => token.text === "p").map((token) => token.type)).toEqual([
      "method",
      "method",
    ]);
    expect(tokens.filter((token) => token.text.toLowerCase() === "this")).toEqual([]);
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

  it("leaves included code uncoloured, so the #include directive keeps its own colours", async () => {
    const { shared: withInclude } = await createMemoryWorkspace({
      [UriUtils.joinPath(ROOT, INCLUDE_MAPPING_PATH).toString()]: JSON.stringify({
        lib: "lib.crmscript",
      }),
      [UriUtils.joinPath(ROOT, "lib.crmscript").toString()]: "Integer x = 1;",
    });
    // Reading an include is asynchronous, so the document is created with a cancellation token.
    const document = await withInclude.workspace.LangiumDocumentFactory.fromString(
      '#include "lib";\nString s;',
      UriUtils.joinPath(ROOT, "main.crmscript"),
      Cancellation.CancellationToken.None,
    );
    withInclude.workspace.LangiumDocuments.addDocument(document);
    await withInclude.workspace.DocumentBuilder.build([document]);
    const tokens = await tokensOf(withInclude, document);
    expect(tokens).toEqual([
      { text: "String", type: "class" },
      { text: "s", type: "variable" },
    ]);
  });
});
