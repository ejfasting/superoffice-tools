import { CstUtils, URI, type LangiumDocument, type LangiumDocuments } from "langium";
import { DefaultRenameProvider, type LangiumServices } from "langium/lsp";
import type {
  Position,
  Range,
  RenameParams,
  TextDocumentPositionParams,
  TextEdit,
  WorkspaceEdit,
} from "vscode-languageserver";
import { isThisKeyword } from "./type-system/struct-use.js";

// `this` links to the struct it is in, so Langium's rename would treat it as a use of the struct's
// name and rewrite it. It is a keyword: a rename never starts on it and never changes it.
export class CrmscriptRenameProvider extends DefaultRenameProvider {
  private readonly documents: LangiumDocuments;

  constructor(services: LangiumServices) {
    super(services);
    this.documents = services.shared.workspace.LangiumDocuments;
  }

  override async rename(
    document: LangiumDocument,
    params: RenameParams,
  ): Promise<WorkspaceEdit | undefined> {
    if (this.isThisAt(document, params.position)) {
      return undefined;
    }
    const edit = await super.rename(document, params);
    if (!edit?.changes) {
      return edit;
    }
    const changes: Record<string, TextEdit[]> = {};
    for (const [uri, edits] of Object.entries(edit.changes)) {
      changes[uri] = edits.filter((change) => !this.replacesThis(uri, change.range));
    }
    return { ...edit, changes };
  }

  override prepareRename(
    document: LangiumDocument,
    params: TextDocumentPositionParams,
  ): Range | undefined {
    if (this.isThisAt(document, params.position)) {
      return undefined;
    }
    return this.renameNodeRange(document, params.position);
  }

  private isThisAt(document: LangiumDocument, position: Position): boolean {
    const offset = document.textDocument.offsetAt(position);
    const root = document.parseResult.value.$cstNode;
    const leaf = CstUtils.findDeclarationNodeAtOffset(root, offset, this.grammarConfig.nameRegexp);
    return leaf !== undefined && isThisKeyword(leaf.text);
  }

  private replacesThis(uri: string, range: Range): boolean {
    const document = this.documents.getDocument(URI.parse(uri));
    return document !== undefined && isThisKeyword(document.textDocument.getText(range));
  }
}
