import type { CRMScriptEntity, ScriptType } from "@superoffice/webapi";
import { describe, expect, it } from "vite-plus/test";
import {
  applyScriptForm,
  changedFieldLabels,
  changedScriptFields,
  isScriptFormEditsOrNull,
  isScriptFormValues,
  requiresIncludeId,
  scriptFormProblems,
  toScriptFormInfo,
  toScriptFormValues,
} from "../src/shared/scriptDetails/scriptForm";
import type { ScriptFormValues } from "../src/shared/scriptDetails/scriptForm";

// The library's ESM build does not load in tests, so its enum values are written out. `as` is safe:
// these are the enum's string values.
const CRMSCRIPT = "CRMScript" as ScriptType;
const JAVASCRIPT = "JavaScript" as ScriptType;
const UNKNOWN = "Unknown" as ScriptType;

const saved: CRMScriptEntity = {
  ejscriptId: 7,
  name: "OnSave",
  description: "Runs on save",
  includeId: "onSave",
  accessKey: "key1",
  scriptType: CRMSCRIPT,
  sourceCode: "print('hi');",
};

const values: ScriptFormValues = {
  name: "OnSave",
  description: "Runs on save",
  includeId: "onSave",
  accessKey: "key1",
  scriptType: "CRMScript",
};

describe("toScriptFormValues", () => {
  it("reads missing text as empty", () => {
    expect(toScriptFormValues({})).toEqual({
      name: "",
      description: "",
      includeId: "",
      accessKey: "",
      scriptType: "",
    });
  });
});

describe("toScriptFormInfo", () => {
  it("turns dates into ISO text and leaves out invalid ones", () => {
    const info = toScriptFormInfo(
      {
        scriptType: CRMSCRIPT,
        uniqueIdentifier: "abc",
        registered: new Date("2026-01-02T03:04:05Z"),
        updated: new Date("x"),
      },
      "#Scripts",
    );
    expect(info).toEqual({
      folderPath: "#Scripts",
      scriptType: "CRMScript",
      uniqueIdentifier: "abc",
      source: "",
      registered: "2026-01-02T03:04:05.000Z",
      updated: undefined,
    });
  });

  it("reads the source code from sourceCode before source", () => {
    expect(toScriptFormInfo({ source: "old", sourceCode: "new" }, "#Scripts").source).toBe("new");
  });

  it("reads the source code from source when sourceCode is empty", () => {
    expect(toScriptFormInfo({ source: "print('hi');", sourceCode: "" }, "#Scripts").source).toBe(
      "print('hi');",
    );
  });
});

describe("applyScriptForm", () => {
  it("writes the form into the entity and keeps the other fields", () => {
    const entity = applyScriptForm(
      { hierarchyId: 102, scriptType: UNKNOWN, htmlOutput: 1 },
      { ...values, scriptType: "JavaScript" },
    );
    expect(entity).toEqual({
      hierarchyId: 102,
      name: "OnSave",
      description: "Runs on save",
      includeId: "onSave",
      accessKey: "key1",
      scriptType: JAVASCRIPT,
      htmlOutput: 1,
    });
  });

  it("keeps the entity's type when the form's type is not a script type", () => {
    expect(
      applyScriptForm({ scriptType: CRMSCRIPT }, { ...values, scriptType: "" }).scriptType,
    ).toBe(CRMSCRIPT);
  });
});

describe("changedScriptFields", () => {
  it("is empty for an untouched form, even when the entity lacks fields the form shows as empty", () => {
    const sparse: CRMScriptEntity = { ejscriptId: 7, name: "OnSave" };
    expect(changedScriptFields(sparse, toScriptFormValues(sparse))).toEqual({});
  });

  it("lists only the changed fields", () => {
    expect(changedScriptFields(saved, { ...values, description: "", accessKey: "key2" })).toEqual({
      description: "",
      accessKey: "key2",
    });
  });

  it("never changes the script type", () => {
    expect(changedScriptFields(saved, { ...values, scriptType: "JavaScript" })).toEqual({});
  });
});

describe("changedFieldLabels", () => {
  it("names the changed fields as the form labels them, in the form's order", () => {
    expect(changedFieldLabels({ includeId: "y", name: "x" })).toEqual(["Name", "Include ID"]);
  });
});

describe("requiresIncludeId", () => {
  const withoutIncludeId = { ...values, includeId: "" };

  it("requires an include ID for a new script", () => {
    expect(requiresIncludeId(withoutIncludeId, true)).toBe(true);
  });

  it("requires a saved script to keep the include ID it has", () => {
    expect(requiresIncludeId(values, false)).toBe(true);
  });

  it("does not require one for a saved script that has none", () => {
    expect(requiresIncludeId(withoutIncludeId, false)).toBe(false);
  });
});

describe("scriptFormProblems", () => {
  it("asks for a name that is not blank", () => {
    expect(scriptFormProblems({ ...values, name: "  " }, values, false)).toEqual(["Enter a name."]);
  });

  it("asks for an include ID when one is required", () => {
    expect(scriptFormProblems({ ...values, includeId: " " }, values, false)).toEqual([
      "Enter an include ID.",
    ]);
  });

  it("asks a new script for a known type", () => {
    expect(scriptFormProblems({ ...values, scriptType: "Unknown" }, values, true)).toEqual([
      "Choose a script type.",
    ]);
  });

  it("does not ask a saved script for a type", () => {
    expect(scriptFormProblems({ ...values, scriptType: "Unknown" }, values, false)).toEqual([]);
  });
});

describe("isScriptFormValues", () => {
  it("accepts form values", () => {
    expect(isScriptFormValues(values)).toBe(true);
  });

  it("rejects a field of the wrong type", () => {
    expect(isScriptFormValues({ ...values, includeId: 1 })).toBe(false);
  });
});

describe("isScriptFormEditsOrNull", () => {
  it("accepts no edits", () => {
    expect(isScriptFormEditsOrNull(null)).toBe(true);
  });

  it("accepts edits with a revision", () => {
    expect(isScriptFormEditsOrNull({ revision: 2, values })).toBe(true);
  });

  it("rejects edits without a revision", () => {
    expect(isScriptFormEditsOrNull({ values })).toBe(false);
  });
});
