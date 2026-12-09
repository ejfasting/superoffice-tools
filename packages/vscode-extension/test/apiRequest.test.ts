import { describe, expect, it } from "vite-plus/test";
import type { ApiOperation, ApiParameter } from "@ejfasting/webapi-spec";
import {
  buildRequest,
  hostOf,
  isMutating,
  joinApiUrl,
  parameterErrors,
} from "../src/shared/webapiTester/apiRequest";
import type { RequestInput } from "../src/shared/webapiTester/apiRequest";

const TENANT = "https://sod.superoffice.com/Cust1/api/";

function param(
  name: string,
  location: ApiParameter["in"],
  extra: Partial<ApiParameter> = {},
): ApiParameter {
  return { name, in: location, description: "", required: false, type: "string", ...extra };
}

const getContact: ApiOperation = {
  id: "v1Contact_Get",
  method: "get",
  path: "/api/v1/Contact/{contactId}",
  summary: "",
  description: "",
  parameters: [
    param("contactId", "path", { required: true, type: "integer" }),
    param("$select", "query"),
    param("SO-Required", "header", { required: true }),
  ],
};

const postContact: ApiOperation = {
  id: "v1Contact_Post",
  method: "post",
  path: "/api/v1/Contact",
  summary: "",
  description: "",
  parameters: [],
  body: { description: "", required: true, schema: { ref: "ContactEntity" } },
};

function input(partial: Partial<RequestInput>): RequestInput {
  return { params: {}, headers: {}, body: "", ...partial };
}

describe("joinApiUrl", () => {
  it("removes the duplicate /api", () => {
    expect(joinApiUrl(TENANT, "/api/v1/Contact/3")).toBe(
      "https://sod.superoffice.com/Cust1/api/v1/Contact/3",
    );
    expect(joinApiUrl("https://host/Cust1/api", "/api/v1/x")).toBe("https://host/Cust1/api/v1/x");
  });

  it("appends the path when the address has no /api", () => {
    expect(joinApiUrl("https://host/Cust1/", "/api/v1/x")).toBe("https://host/Cust1/api/v1/x");
    expect(joinApiUrl("https://host/Cust1", "v1/x")).toBe("https://host/Cust1/v1/x");
  });
});

describe("hostOf", () => {
  it("gives the host, or the text for an invalid URL", () => {
    expect(hostOf("https://sod.superoffice.com:443/Cust1/api/")).toBe("sod.superoffice.com");
    expect(hostOf("http://localhost:8080/x")).toBe("localhost:8080");
    expect(hostOf("not a url")).toBe("not a url");
  });
});

describe("isMutating", () => {
  it("treats every REST method except GET as changing data", () => {
    expect(isMutating("rest", getContact)).toBe(false);
    expect(isMutating("rest", postContact)).toBe(true);
    expect(isMutating("rest", { ...getContact, method: "delete" })).toBe(true);
  });

  it("uses the Agents method name", () => {
    const agent = (name: string): ApiOperation => ({
      ...postContact,
      path: `/api/v1/Agents/Contact/${name}`,
    });
    expect(isMutating("agents", agent("GetContactEntity"))).toBe(false);
    expect(isMutating("agents", agent("FindContact"))).toBe(false);
    expect(isMutating("agents", agent("IsDeleted"))).toBe(false);
    expect(isMutating("agents", agent("Get"))).toBe(false);
    expect(isMutating("agents", agent("SaveContactEntity"))).toBe(true);
    expect(isMutating("agents", agent("DeleteContactEntity"))).toBe(true);
    // A word that only starts with a read verb is not a read.
    expect(isMutating("agents", agent("Issue"))).toBe(true);
    expect(isMutating("agents", agent("Hash"))).toBe(true);
  });
});

describe("parameterErrors", () => {
  it("requires required parameters", () => {
    expect(parameterErrors(param("id", "path", { required: true }), " ")).toEqual([
      "id is required.",
    ]);
    expect(parameterErrors(param("q", "query"), "")).toEqual([]);
  });

  it("checks integers and numbers", () => {
    expect(parameterErrors(param("id", "path", { type: "integer" }), "3.5")).toEqual([
      "id must be a whole number.",
    ]);
    expect(parameterErrors(param("id", "path", { type: "integer" }), "-3")).toEqual([]);
    expect(parameterErrors(param("n", "query", { type: "number" }), "abc")).toEqual([
      "n must be a number.",
    ]);
    expect(parameterErrors(param("n", "query", { type: "number" }), "1.5e3")).toEqual([]);
  });
});

describe("buildRequest", () => {
  it("fills in the path, query and headers", () => {
    const result = buildRequest(
      getContact,
      input({
        params: { contactId: " 3 ", $select: "Name,Department", "SO-Required": "x" },
        headers: { "SO-Language": "en", "SO-Culture": "  " },
      }),
      TENANT,
    );
    expect(result).toEqual({
      ok: true,
      request: {
        method: "GET",
        url: "https://sod.superoffice.com/Cust1/api/v1/Contact/3?%24select=Name%2CDepartment",
        headers: { Accept: "application/json", "SO-Required": "x", "SO-Language": "en" },
      },
    });
  });

  it("encodes path values", () => {
    const result = buildRequest(
      {
        ...getContact,
        parameters: [param("name", "path", { required: true })],
        path: "/api/v1/List/{name}",
      },
      input({ params: { name: "a/b c" } }),
      TENANT,
    );
    expect(result.ok && result.request.url).toBe(
      "https://sod.superoffice.com/Cust1/api/v1/List/a%2Fb%20c",
    );
  });

  it("lists every problem", () => {
    expect(buildRequest(getContact, input({ params: { contactId: "x" } }), TENANT)).toEqual({
      ok: false,
      errors: ["contactId must be a whole number.", "SO-Required is required."],
    });
  });

  it("sends a JSON body with a content type", () => {
    expect(buildRequest(postContact, input({ body: ' {"Name":"Acme"} ' }), TENANT)).toEqual({
      ok: true,
      request: {
        method: "POST",
        url: "https://sod.superoffice.com/Cust1/api/v1/Contact",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: '{"Name":"Acme"}',
      },
    });
  });

  it("rejects a missing or invalid body", () => {
    expect(buildRequest(postContact, input({}), TENANT)).toEqual({
      ok: false,
      errors: ["The body is required."],
    });
    const invalid = buildRequest(postContact, input({ body: "{" }), TENANT);
    expect(invalid.ok).toBe(false);
    expect(!invalid.ok && invalid.errors[0]).toMatch(/^The body is not valid JSON/);
  });

  it("ignores a body for endpoints without one", () => {
    const result = buildRequest(
      getContact,
      input({ params: { contactId: "1", "SO-Required": "x" }, body: "{" }),
      TENANT,
    );
    expect(result.ok && result.request.body).toBeUndefined();
  });
});
