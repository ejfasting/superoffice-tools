import { describe, expect, it } from "vite-plus/test";
import { convertSwagger } from "../src/convert.js";
import { buildMeta, findSwaggerEntry, SWAGGER_SOURCES } from "../src/sources.js";

describe("findSwaggerEntry", () => {
  it("returns the only JSON file", () => {
    expect(findSwaggerEntry(["readme.txt", "Swagger-v1-REST.JSON"])).toBe("Swagger-v1-REST.JSON");
  });

  it("throws when there is no JSON file or more than one", () => {
    expect(() => findSwaggerEntry(["readme.txt"])).toThrow("found 0");
    expect(() => findSwaggerEntry(["a.json", "b.json"])).toThrow("found 2");
  });
});

describe("buildMeta", () => {
  it("counts operations and schemas", () => {
    const converted = convertSwagger(
      {
        swagger: "2.0",
        paths: {
          "/a": { get: { operationId: "a" }, post: { operationId: "b" } },
        },
      },
      "agents",
    );
    expect(buildMeta("agents", converted, "abc", new Date("2026-12-08T10:00:00Z"))).toEqual({
      kind: "agents",
      sourceUrl: SWAGGER_SOURCES.agents,
      downloadedAt: "2026-12-08T10:00:00.000Z",
      sha256: "abc",
      operationCount: 2,
      schemaCount: 0,
    });
  });
});
