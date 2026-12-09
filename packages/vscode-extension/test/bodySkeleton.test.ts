import { describe, expect, it } from "vite-plus/test";
import type { ApiSchemas } from "@ejfasting/webapi-spec";
import { bodySkeleton } from "../src/shared/webapiTester/bodySkeleton";

const schemas: ApiSchemas = {
  Contact: {
    type: "object",
    properties: {
      ContactId: { type: "integer", readOnly: true },
      Name: { type: "string" },
      Active: { type: "boolean" },
      Rating: { type: "number" },
      Kind: { type: "string", enum: ["Company", "Person"] },
      Persons: { type: "array", items: { ref: "Person" } },
      Category: { ref: "Category" },
      Parent: { ref: "Contact" },
      Extra: { type: "object", additionalProperties: { type: "string" } },
      Unknown: {},
    },
  },
  Category: { type: "object", properties: { Id: { type: "integer" }, Owner: { ref: "Owner" } } },
  Owner: { type: "object", properties: { Name: { type: "string" } } },
  Person: { type: "object", properties: { Name: { type: "string" } } },
};

describe("bodySkeleton", () => {
  it("fills in properties, skips read-only ones and stops at the depth limit", () => {
    expect(bodySkeleton({ ref: "Contact" }, schemas)).toEqual({
      Name: "",
      Active: false,
      Rating: 0,
      Kind: "Company",
      Persons: [],
      Category: { Id: 0, Owner: null },
      Parent: null,
      Extra: {},
      Unknown: null,
    });
  });

  it("goes deeper with a larger depth, but never into a schema already being filled in", () => {
    const deep = bodySkeleton({ ref: "Contact" }, schemas, 5);
    expect(deep).toMatchObject({ Category: { Owner: { Name: "" } }, Parent: null });
  });

  it("handles inline and unknown schemas", () => {
    expect(bodySkeleton({ type: "array", items: { type: "string" } }, schemas)).toEqual([]);
    expect(bodySkeleton({ type: "string" }, schemas)).toBe("");
    expect(bodySkeleton({ ref: "Missing" }, schemas)).toBeNull();
    expect(bodySkeleton({ ref: "Person" }, schemas, 0)).toBeNull();
  });
});
