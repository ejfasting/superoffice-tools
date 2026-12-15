import {
  DefaultScopeComputation,
  type AstNode,
  type AstNodeDescription,
  type LangiumDocument,
  type MultiMap,
} from "langium";
import { isStruct } from "./generated/ast.js";

// A script's declarations are visible only inside that script. Included files are expanded into
// the script's own text before parsing, and classes come from the built-in definition library,
// so no other script needs them.
export class CrmscriptScopeComputation extends DefaultScopeComputation {
  override collectExportedSymbols(): Promise<AstNodeDescription[]> {
    return Promise.resolve([]);
  }

  // A struct's fields and methods are reached only after a dot (`this.brand`, `car.brand`), never
  // by their bare name, so they are not local symbols of the struct.
  protected override addLocalSymbol(
    node: AstNode,
    document: LangiumDocument,
    symbols: MultiMap<AstNode, AstNodeDescription>,
  ): void {
    if (isStruct(node.$container)) {
      return;
    }
    super.addLocalSymbol(node, document, symbols);
  }
}
