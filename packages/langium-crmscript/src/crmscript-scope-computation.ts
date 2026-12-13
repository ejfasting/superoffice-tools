import { DefaultScopeComputation, type AstNodeDescription } from "langium";

// A script's declarations are visible only inside that script. Included files are expanded into
// the script's own text before parsing, and classes come from the built-in definition library,
// so no other script needs them.
export class CrmscriptScopeComputation extends DefaultScopeComputation {
  override collectExportedSymbols(): Promise<AstNodeDescription[]> {
    return Promise.resolve([]);
  }
}
