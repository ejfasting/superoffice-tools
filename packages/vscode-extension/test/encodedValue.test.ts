import { describe, expect, it } from "vite-plus/test";
import {
  formatEncoded,
  localizeEncoded,
  parseEncoded,
  parseEncodedInt,
} from "../src/shared/superoffice/encodedValue";

describe("parseEncoded", () => {
  it("decodes numbers", () => {
    expect(parseEncoded("[I:123]")).toEqual({ kind: "int", value: 123 });
    expect(parseEncoded("[I:-7]")).toEqual({ kind: "int", value: -7 });
    expect(parseEncoded("[F:12345.6789]")).toEqual({ kind: "float", value: 12345.6789 });
    expect(parseEncoded("[M:123.45]")).toEqual({ kind: "money", value: 123.45 });
    expect(parseEncoded("[TS:500]")).toEqual({ kind: "timeSpan", seconds: 500 });
  });

  it("decodes int arrays", () => {
    expect(parseEncoded("[A:3,4,5]")).toEqual({ kind: "intArray", values: [3, 4, 5] });
    expect(parseEncoded("[A:]")).toEqual({ kind: "intArray", values: [] });
  });

  it("reads dates in invariant, dotted and ISO form", () => {
    const date = { year: 2013, month: 12, day: 31 };
    expect(parseEncoded("[D:12/31/2013]")).toEqual({ kind: "date", date });
    expect(parseEncoded("[D:31.12.2013]")).toEqual({ kind: "date", date });
    expect(parseEncoded("[D:2013-12-31]")).toEqual({ kind: "date", date });
  });

  it("reads date-times with and without fractional seconds", () => {
    const date = { year: 2013, month: 12, day: 31 };
    expect(parseEncoded("[DT:12/31/2013 23:59:59.0000000]")).toEqual({
      kind: "dateTime",
      date,
      time: { hours: 23, minutes: 59, seconds: 59 },
    });
    expect(parseEncoded("[DT:12/31/2013 14:53]")).toEqual({
      kind: "dateTime",
      date,
      time: { hours: 14, minutes: 53, seconds: 0 },
    });
    expect(parseEncoded("[DT:12/31/2013]")).toEqual({
      kind: "dateTime",
      date,
      time: { hours: 0, minutes: 0, seconds: 0 },
    });
  });

  it("keeps years 0-99 instead of mapping them to 1900-1999", () => {
    expect(parseEncoded("[D:01/01/0001]")).toEqual({
      kind: "date",
      date: { year: 1, month: 1, day: 1 },
    });
    expect(parseEncoded("[DT:01/01/0050 10:00]")).toEqual({
      kind: "dateTime",
      date: { year: 50, month: 1, day: 1 },
      time: { hours: 10, minutes: 0, seconds: 0 },
    });
    expect(localizeEncoded("[D:01/01/0001]", "en-US")).toBe("1/1/1");
    expect(localizeEncoded("[DT:01/01/0050 10:00]", "en-US")).toBe("1/1/50, 10:00 AM");
  });

  it("decodes times and binary data", () => {
    expect(parseEncoded("[T:14:52]")).toEqual({
      kind: "time",
      time: { hours: 14, minutes: 52, seconds: 0 },
    });
    expect(parseEncoded("[B:X98a]")).toEqual({ kind: "binary", data: "X98a" });
  });

  it("returns plain, unknown and malformed values as strings", () => {
    for (const raw of [
      "Hello",
      "",
      "[I:abc]",
      "[I:1.5]",
      "[Q:1]",
      "[D:02/30/2020]",
      "[T:25:00]",
      "[A:1,x]",
      "[I:1] trailing",
    ]) {
      expect(parseEncoded(raw)).toEqual({ kind: "string", value: raw });
    }
  });
});

describe("parseEncodedInt", () => {
  it("returns the integer only for encoded integers", () => {
    expect(parseEncodedInt("[I:4]")).toBe(4);
    expect(parseEncodedInt("4")).toBeUndefined();
    expect(parseEncodedInt("[F:4]")).toBeUndefined();
  });
});

describe("formatEncoded", () => {
  it("formats numbers for the locale", () => {
    expect(localizeEncoded("[F:1234.5]", "nb-NO")).toBe("1\u00a0234,5");
    expect(localizeEncoded("[F:1234.5]", "en-US")).toBe("1,234.5");
    expect(localizeEncoded("[I:12345]", "en-US")).toBe("12345");
    expect(localizeEncoded("[M:3]", "en-US")).toBe("3.00");
  });

  it("formats dates and times without shifting the time zone", () => {
    expect(localizeEncoded("[D:12/31/2013]", "en-US")).toBe("12/31/2013");
    expect(localizeEncoded("[DT:12/31/2013 23:59:00]", "en-US")).toBe("12/31/2013, 11:59 PM");
    expect(localizeEncoded("[T:14:52]", "en-GB")).toBe("14:52");
    expect(localizeEncoded("[T:14:52:30]", "en-GB")).toBe("14:52:30");
    expect(localizeEncoded("[D:31.12.2013]", "nb-NO")).toBe("31.12.2013");
  });

  it("formats time spans, arrays and strings", () => {
    expect(formatEncoded({ kind: "timeSpan", seconds: 93_784 })).toBe("1d 2h 3m 4s");
    expect(formatEncoded({ kind: "timeSpan", seconds: 0 })).toBe("0s");
    expect(localizeEncoded("[A:3,4,5]")).toBe("3, 4, 5");
    expect(localizeEncoded("plain")).toBe("plain");
  });
});
