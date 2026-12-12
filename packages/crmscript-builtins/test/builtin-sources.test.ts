import { describe, expect, it } from "vite-plus/test";
import { commitOfMeta, latestCommitSha, listedFileNames } from "../src/builtin-sources.js";

describe("latestCommitSha", () => {
  it("returns the first commit's SHA", () => {
    expect(latestCommitSha([{ sha: "abc" }, { sha: "def" }])).toBe("abc");
  });

  it("throws when there is no commit", () => {
    expect(() => latestCommitSha([])).toThrow("no commit");
  });
});

describe("listedFileNames", () => {
  it("keeps only files", () => {
    expect(
      listedFileNames([
        { type: "file", name: "CRMScript.Native.Timer.yml" },
        { type: "dir", name: "images" },
      ]),
    ).toEqual(["CRMScript.Native.Timer.yml"]);
  });
});

describe("commitOfMeta", () => {
  it("reads the commit, or undefined when there is none", () => {
    expect(commitOfMeta({ commit: "abc" })).toBe("abc");
    expect(commitOfMeta({})).toBeUndefined();
  });
});
