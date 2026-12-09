import { describe, expect, it } from "vite-plus/test";
import { cleanText, convertSchema, convertSwagger, schemaReferences } from "../src/convert.js";
import { asSwaggerDocument } from "../src/swagger.js";
import type { SwaggerDocument, SwaggerParameter } from "../src/swagger.js";

const languageHeader: SwaggerParameter = {
  name: "SO-Language",
  in: "header",
  description: "Language\r\ncode",
  required: false,
  type: "string",
};

const doc: SwaggerDocument = {
  swagger: "2.0",
  info: { title: "SuperOffice REST API v1" },
  paths: {
    "/api/v1/Person/{personId}": {
      get: {
        operationId: "v1Person_Get",
        tags: ["Person"],
        summary: "Get a person",
        parameters: [
          { name: "personId", in: "path", type: "integer", format: "int32" },
          { name: "$select", in: "query", type: "string", description: "Fields" },
          languageHeader,
        ],
      },
      delete: { operationId: "v1Person_Delete", tags: ["Person"], parameters: [languageHeader] },
    },
    "/api/v1/Contact": {
      post: {
        operationId: "v1Contact_Post",
        tags: ["Contact"],
        parameters: [
          {
            name: "entity",
            in: "body",
            required: true,
            schema: { $ref: "#/definitions/ContactEntity" },
          },
          { name: "SO-Required", in: "header", required: true, type: "string" },
        ],
      },
    },
    "/api/v1/Contact/{id}/Image": {
      put: {
        operationId: "v1Contact_SaveImage",
        tags: ["Contact"],
        parameters: [
          { name: "id", in: "path", required: true, type: "integer" },
          { name: "file", in: "formData", type: "file" },
        ],
      },
    },
  },
  definitions: {
    ContactEntity: {
      type: "object",
      properties: {
        Name: { type: "string", description: "Name<para />of contact" },
        Category: { $ref: "#/definitions/Category" },
      },
    },
    Category: { type: "object", properties: { Id: { type: "integer" } } },
    Unused: { type: "object" },
  },
};

describe("convertSwagger", () => {
  const { catalog, schemas } = convertSwagger(doc, "rest");

  it("groups operations by tag, sorted by name, then path and method", () => {
    expect(catalog.title).toBe("SuperOffice REST API v1");
    expect(
      catalog.groups.map((group) => [
        group.name,
        group.operations.map((op) => `${op.method} ${op.path}`),
      ]),
    ).toEqual([
      ["Contact", ["post /api/v1/Contact", "put /api/v1/Contact/{id}/Image"]],
      ["Person", ["get /api/v1/Person/{personId}", "delete /api/v1/Person/{personId}"]],
    ]);
  });

  it("moves optional headers to commonHeaders once and keeps required headers", () => {
    expect(catalog.commonHeaders).toEqual([
      {
        name: "SO-Language",
        in: "header",
        description: "Language\ncode",
        required: false,
        type: "string",
      },
    ]);
    const post = catalog.groups[0]?.operations[0];
    expect(post?.parameters.map((p) => p.name)).toEqual(["SO-Required"]);
  });

  it("marks path parameters as required", () => {
    const get = catalog.groups[1]?.operations[0];
    expect(get?.parameters).toEqual([
      {
        name: "personId",
        in: "path",
        description: "",
        required: true,
        type: "integer",
        format: "int32",
      },
      { name: "$select", in: "query", description: "Fields", required: false, type: "string" },
    ]);
  });

  it("converts the body and flags file uploads", () => {
    const [post, put] = catalog.groups[0]?.operations ?? [];
    expect(post?.body).toEqual({
      description: "",
      required: true,
      schema: { ref: "ContactEntity" },
    });
    expect(put?.fileUpload).toBe(true);
    expect(put?.body).toBeUndefined();
  });

  it("keeps only schemas that bodies use, following references", () => {
    expect(Object.keys(schemas)).toEqual(["Category", "ContactEntity"]);
    expect(schemas.ContactEntity?.properties?.Name?.description).toBe("Name\nof contact");
  });
});

describe("convertSchema", () => {
  it("turns $ref into a schema name and drops additionalProperties: true", () => {
    expect(
      convertSchema({
        type: "object",
        additionalProperties: true,
        properties: { List: { type: "array", items: { $ref: "#/definitions/Item" } } },
      }),
    ).toEqual({
      type: "object",
      properties: { List: { type: "array", items: { ref: "Item" } } },
    });
  });

  it("keeps a typed additionalProperties", () => {
    expect(convertSchema({ type: "object", additionalProperties: { type: "string" } })).toEqual({
      type: "object",
      additionalProperties: { type: "string" },
    });
  });
});

describe("schemaReferences", () => {
  it("lists direct references without duplicates", () => {
    expect(
      schemaReferences({
        type: "object",
        properties: {
          A: { ref: "Item" },
          B: { type: "array", items: { ref: "Item" } },
          C: { type: "object", additionalProperties: { ref: "Other" } },
        },
      }),
    ).toEqual(["Item", "Other"]);
  });
});

describe("cleanText", () => {
  it("normalizes line endings and para tags", () => {
    expect(cleanText("  One\r\nTwo<para />Three\n\n\n\nFour ")).toBe("One\nTwo\nThree\n\nFour");
  });

  it("returns an empty string for undefined", () => {
    expect(cleanText(undefined)).toBe("");
  });
});

describe("asSwaggerDocument", () => {
  it("accepts a Swagger 2.0 document", () => {
    expect(asSwaggerDocument({ swagger: "2.0", paths: {} })).toEqual({ swagger: "2.0", paths: {} });
  });

  it("rejects other documents", () => {
    expect(() => asSwaggerDocument({ openapi: "3.0.0", paths: {} })).toThrow("Swagger 2.0");
    expect(() => asSwaggerDocument({ swagger: "2.0" })).toThrow("no paths");
    expect(() => asSwaggerDocument(null)).toThrow();
  });
});
