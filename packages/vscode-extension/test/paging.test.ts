import { describe, expect, it } from "vite-plus/test";
import { fetchAllPages } from "../src/shared/superoffice/paging";

describe("fetchAllPages", () => {
  it("starts at page 0 and stops at the first short page", async () => {
    const requested: number[] = [];
    const data = [1, 2, 3, 4, 5];
    const rows = await fetchAllPages(async (page, pageSize) => {
      requested.push(page);
      return data.slice(page * pageSize, (page + 1) * pageSize);
    }, 2);
    expect(rows).toEqual([1, 2, 3, 4, 5]);
    expect(requested).toEqual([0, 1, 2]);
  });

  it("asks for one extra page when the last page is exactly full", async () => {
    const requested: number[] = [];
    const rows = await fetchAllPages(async (page) => {
      requested.push(page);
      return page < 2 ? ["a", "b"] : [];
    }, 2);
    expect(rows).toEqual(["a", "b", "a", "b"]);
    expect(requested).toEqual([0, 1, 2]);
  });
});
