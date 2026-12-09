import { describe, expect, it } from "vite-plus/test";
import type { ApiCatalog, ApiOperation } from "@ejfasting/webapi-spec";
import { initialRequestInput, requestTabContent } from "../src/shared/webapiTester/requestTab";

const put: ApiOperation = {
  id: "v1Contact_Put",
  method: "put",
  path: "/api/v1/Contact/{contactId}",
  summary: "",
  description: "",
  parameters: [
    { name: "contactId", in: "path", description: "", required: true, type: "integer" },
    { name: "$top", in: "query", description: "", required: false, type: "integer", default: 10 },
  ],
  body: { description: "", required: true, schema: { ref: "Contact" } },
};

const catalog: ApiCatalog = {
  kind: "rest",
  title: "REST",
  commonHeaders: [
    { name: "SO-Language", in: "header", description: "", required: false, type: "string" },
  ],
  groups: [{ name: "Contact", operations: [put] }],
};

describe("requestTabContent", () => {
  it("adds the body skeleton, common headers and whether to confirm", () => {
    const content = requestTabContent(
      catalog,
      put,
      { Contact: { type: "object", properties: { Name: { type: "string" } } } },
      "https://host/api/",
    );
    expect(content).toEqual({
      kind: "rest",
      operation: put,
      commonHeaders: catalog.commonHeaders,
      initialBody: '{\n  "Name": ""\n}',
      webApiUri: "https://host/api/",
      mutating: true,
    });
  });

  it("leaves the body empty for endpoints without one", () => {
    const get: ApiOperation = { ...put, method: "get", body: undefined };
    const content = requestTabContent(catalog, get, {}, "https://host/api/");
    expect(content.initialBody).toBe("");
    expect(content.mutating).toBe(false);
  });
});

describe("initialRequestInput", () => {
  it("uses parameter defaults and the initial body, empty when the schema is unknown", () => {
    const content = requestTabContent(catalog, put, {}, "https://host/api/");
    expect(initialRequestInput(content)).toEqual({
      params: { contactId: "", $top: "10" },
      headers: {},
      body: "",
    });
  });
});
