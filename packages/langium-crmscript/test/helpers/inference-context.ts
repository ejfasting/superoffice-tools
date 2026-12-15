import type { LangiumSharedServices } from "langium/lsp";
import { BuiltinClasses } from "../../src/builtin/builtin-classes.js";
import type { InferenceContext } from "../../src/type-system/infer.js";

// A fresh cache on every call, so one test's inferred types never leak into another's.
export function createInferenceContext(shared: LangiumSharedServices): InferenceContext {
  const builtinClasses = new BuiltinClasses(shared.workspace.IndexManager);
  return { cache: new Map(), classNamed: (name) => builtinClasses.classNamed(name) };
}
