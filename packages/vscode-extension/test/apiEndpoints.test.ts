import { describe, expect, it } from "vite-plus/test";
import type { ApiCatalog } from "@ejfasting/webapi-spec";
import {
  countEndpoints,
  displayPath,
  endpointRows,
  filterEndpointGroups,
  summarizeCatalog,
} from "../src/shared/webapiTester/apiEndpoints";
import type { EndpointGroup } from "../src/shared/webapiTester/apiEndpoints";

const catalog: ApiCatalog = {
  kind: "rest",
  title: "REST",
  commonHeaders: [],
  groups: [
    {
      name: "Contact",
      operations: [
        {
          id: "c1",
          method: "get",
          path: "/api/v1/Contact/{contactId}",
          summary: "Get a contact",
          description: "Long text",
          parameters: [],
        },
        {
          id: "c2",
          method: "delete",
          path: "/api/v1/Contact/{contactId}",
          summary: "Delete a contact",
          description: "",
          parameters: [],
        },
      ],
    },
    {
      name: "Person",
      operations: [
        {
          id: "p1",
          method: "get",
          path: "/api/v1/Person",
          summary: "List persons",
          description: "",
          parameters: [],
        },
      ],
    },
  ],
};

const groups: readonly EndpointGroup[] = summarizeCatalog(catalog);

describe("summarizeCatalog", () => {
  it("keeps the ID, method, path and summary", () => {
    expect(groups[0]?.endpoints[0]).toEqual({
      id: "c1",
      method: "get",
      path: "/api/v1/Contact/{contactId}",
      summary: "Get a contact",
    });
    expect(countEndpoints(groups)).toBe(3);
  });
});

describe("filterEndpointGroups", () => {
  it("returns everything for an empty filter", () => {
    expect(filterEndpointGroups(groups, "  ")).toBe(groups);
  });

  it("requires every word to match method, path, summary or group", () => {
    const ids = (filter: string): string[] =>
      filterEndpointGroups(groups, filter).flatMap((group) => group.endpoints.map((e) => e.id));
    expect(ids("GET contact")).toEqual(["c1"]);
    expect(ids("person")).toEqual(["p1"]);
    expect(ids("delete")).toEqual(["c2"]);
    expect(ids("nothing")).toEqual([]);
  });
});

describe("endpointRows", () => {
  it("shows endpoints of open groups only", () => {
    const rows = endpointRows(groups, (name) => name === "Contact");
    expect(
      rows.map(({ key, level, parentKey, expandable, expanded }) => ({
        key,
        level,
        parentKey,
        expandable,
        expanded,
      })),
    ).toEqual([
      { key: "group:Contact", level: 1, parentKey: undefined, expandable: true, expanded: true },
      {
        key: "endpoint:c1",
        level: 2,
        parentKey: "group:Contact",
        expandable: false,
        expanded: false,
      },
      {
        key: "endpoint:c2",
        level: 2,
        parentKey: "group:Contact",
        expandable: false,
        expanded: false,
      },
      { key: "group:Person", level: 1, parentKey: undefined, expandable: true, expanded: false },
    ]);
  });
});

describe("displayPath", () => {
  it("removes the version prefix", () => {
    expect(displayPath("/api/v1/Contact/{contactId}")).toBe("/Contact/{contactId}");
    expect(displayPath("/other")).toBe("/other");
  });
});
