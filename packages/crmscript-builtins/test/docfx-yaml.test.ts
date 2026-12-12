import { describe, expect, it } from "vite-plus/test";
import { asDocfxFile } from "../src/docfx-yaml.js";

describe("asDocfxFile", () => {
  it("keeps the fields the converter reads", () => {
    const file = asDocfxFile({
      items: [
        {
          uid: "CRMScript.Native.Timer.start()",
          name: "start()",
          type: "Method",
          summary: null,
          example: ["ignored"],
          syntax: {
            content: "Void start()",
            parameters: [{ id: "x", type: "CRMScript.Global.Integer", description: "ignored" }],
            return: { type: "CRMScript.Global.Void" },
          },
        },
      ],
    });
    expect(file.items[0]).toEqual({
      uid: "CRMScript.Native.Timer.start()",
      name: "start()",
      type: "Method",
      summary: undefined,
      syntax: {
        content: "Void start()",
        parameters: [{ id: "x", type: "CRMScript.Global.Integer" }],
        returnType: "CRMScript.Global.Void",
      },
    });
  });

  it("rejects a file without items or an item without a uid", () => {
    expect(() => asDocfxFile({})).toThrow("no items list");
    expect(() => asDocfxFile({ items: [{ name: "x", type: "Method" }] })).toThrow("Item 0");
  });
});
