import type { CRMScriptEntity } from "@superoffice/webapi";
import type { ScriptFileType } from "../explorer/scriptFilePath";

/**
 * Reads a script's code. SuperOffice keeps CRMScript code in `source` and TypeScript code in
 * `sourceCode`, and leaves the other field empty.
 * @param scriptEntity - The script, as SuperOffice returned it.
 * @returns The code, or an empty string when the script has none.
 */
export function scriptSourceOf(scriptEntity: CRMScriptEntity): string {
  // Compared by name, as `scriptForm.ts` does: the library's `ScriptType` enum cannot be loaded
  // outside the bundle, so `shared/` only imports its types.
  const scriptType: string | undefined = scriptEntity.scriptType;
  if (scriptType === "CRMScript") {
    return scriptEntity.source ?? "";
  }
  return scriptEntity.sourceCode ?? "";
}

/** The `CRMScriptEntity` field that holds a script's code. */
export type ScriptSourceField = "source" | "sourceCode";

/**
 * Tells which field an upload writes a script's code to. SuperOffice overwrites `source` of a
 * TypeScript script when it is saved, so its code must go to `sourceCode`.
 * @param scriptType - The script type, from the file's extension.
 * @returns `source` for CRMScript, `sourceCode` for TypeScript.
 */
export function sourceFieldOf(scriptType: ScriptFileType): ScriptSourceField {
  return scriptType === "CRMScript" ? "source" : "sourceCode";
}
