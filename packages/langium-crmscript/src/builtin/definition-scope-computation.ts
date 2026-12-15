import {
  DefaultScopeComputation,
  type AstNode,
  type AstNodeDescription,
  type LangiumDocument,
  type Stream,
  stream,
} from "langium";
import type { CancellationToken } from "vscode-languageserver";
import { isBuiltinExceptions, isDefinitionModel, type DefinitionModel } from "../generated/ast.js";

// Besides the top-level definitions, a definition document exports the variables declared in an
// `exceptions` block, which Langium's default does not reach because they are nested.
export class CrmscriptDefinitionScopeComputation extends DefaultScopeComputation {
  override collectExportedSymbols(
    document: LangiumDocument,
    cancelToken?: CancellationToken,
  ): Promise<AstNodeDescription[]> {
    return this.collectExportedSymbolsForNode(
      document.parseResult.value,
      document,
      (root) => (isDefinitionModel(root) ? topLevelAndExceptionVariables(root) : []),
      cancelToken,
    );
  }
}

function topLevelAndExceptionVariables(root: DefinitionModel): Stream<AstNode> {
  return stream<AstNode>(root.definitionelements).flatMap((element) =>
    isBuiltinExceptions(element) ? element.variables : [element],
  );
}
