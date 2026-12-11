import { describe, expect, it } from "vite-plus/test";
import {
  displayBody,
  formatBytes,
  formatDuration,
  jsonChildren,
  jsonPreview,
  responseText,
  revealsResponse,
  statusCategory,
  truncateUtf8,
} from "../src/shared/webapiTester/responseFormat";

describe("formatBytes", () => {
  it("uses B, KB and MB", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1023)).toBe("1023 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(2.25 * 1024 * 1024)).toBe("2.3 MB");
  });
});

describe("formatDuration", () => {
  it("uses ms below a second and s above", () => {
    expect(formatDuration(119.6)).toBe("120 ms");
    expect(formatDuration(1250)).toBe("1.25 s");
    expect(formatDuration(3000)).toBe("3 s");
  });
});

describe("statusCategory", () => {
  it("groups status codes", () => {
    expect(statusCategory(204)).toBe("success");
    expect(statusCategory(304)).toBe("redirect");
    expect(statusCategory(404)).toBe("clientError");
    expect(statusCategory(500)).toBe("serverError");
    expect(statusCategory(101)).toBe("other");
  });
});

describe("displayBody", () => {
  it("parses JSON", () => {
    expect(displayBody('{"a":[1]}', "application/json; charset=utf-8", false)).toEqual({
      kind: "json",
      value: { a: [1] },
      pretty: '{\n  "a": [\n    1\n  ]\n}',
    });
    expect(displayBody("[1]", "application/problem+json", false).kind).toBe("json");
  });

  it("parses JSON without a content type", () => {
    expect(displayBody(" [1] ", "", false).kind).toBe("json");
  });

  it("shows other, invalid or truncated bodies as text", () => {
    expect(displayBody("<p/>", "text/html", false)).toEqual({ kind: "text", text: "<p/>" });
    expect(displayBody("{oops", "application/json", false).kind).toBe("text");
    expect(displayBody('{"a":1}', "application/json", true).kind).toBe("text");
  });

  it("recognizes an empty body", () => {
    expect(displayBody("  ", "application/json", false)).toEqual({ kind: "empty" });
  });
});

describe("truncateUtf8", () => {
  it("keeps short text", () => {
    expect(truncateUtf8("abc", 3)).toEqual({ text: "abc", sizeBytes: 3, truncated: false });
  });

  it("cuts by bytes without splitting a character", () => {
    // "æ" is two bytes in UTF-8.
    expect(truncateUtf8("aæb", 2)).toEqual({ text: "a", sizeBytes: 4, truncated: true });
    expect(truncateUtf8("aæb", 3)).toEqual({ text: "aæ", sizeBytes: 4, truncated: true });
  });
});

describe("jsonPreview and jsonChildren", () => {
  it("previews values", () => {
    expect(jsonPreview([1, 2])).toBe("[2]");
    expect(jsonPreview({ a: 1 })).toBe("{1}");
    expect(jsonPreview("x")).toBe('"x"');
    expect(jsonPreview(null)).toBe("null");
  });

  it("lists children", () => {
    expect(jsonChildren(["a", "b"])).toEqual([
      ["0", "a"],
      ["1", "b"],
    ]);
    expect(jsonChildren({ a: 1 })).toEqual([["a", 1]]);
    expect(jsonChildren(3)).toEqual([]);
  });
});

describe("responseText", () => {
  it("pretty-prints JSON for the JSON editor and keeps other text", () => {
    expect(responseText('{"a":1}', "application/json")).toEqual({
      text: '{\n  "a": 1\n}',
      language: "json",
    });
    expect(responseText("<p/>", "text/html")).toEqual({ text: "<p/>", language: "plaintext" });
    // Large numbers and number spellings stay as the server sent them.
    expect(responseText('{"Id":9007199254740993,"Rate":1.50}', "application/json").text).toBe(
      '{\n  "Id": 9007199254740993,\n  "Rate": 1.50\n}',
    );
  });
});

describe("revealsResponse", () => {
  it("reveals a response that ends a request", () => {
    expect(revealsResponse({ kind: "sending" }, { kind: "response" })).toBe(true);
  });

  it("reveals an error that ends a request", () => {
    expect(revealsResponse({ kind: "sending" }, { kind: "error" })).toBe(true);
  });

  it("does not reveal a result without a request before it", () => {
    expect(revealsResponse(undefined, { kind: "response" })).toBe(false);
  });

  it("does not reveal a result that follows another result", () => {
    expect(revealsResponse({ kind: "response" }, { kind: "error" })).toBe(false);
  });
});
