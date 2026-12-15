import {
  AstNode,
  DefaultWorkspaceManager,
  FileSystemNode,
  LangiumDocument,
  LangiumDocumentFactory,
  LangiumSharedCoreServices,
  URI,
} from "langium";
import { WorkspaceFolder } from "vscode-languageserver";
import { builtins } from "@ejfasting/crmscript-builtins";
import { BUILTIN_EXCEPTIONS, BUILTIN_EXCEPTIONS_URI } from "./builtin-exceptions.js";

const DEFINITION_EXTENSION = ".crmscript-definition";

export const BUILTIN_LIBRARY_URI = URI.parse("builtins:///library.crmscript-definition");

export interface BuiltinDocument {
  readonly uri: URI;
  readonly text: string;
}

// The language server loads every one of these, and the editor serves each text at its URI so
// "Go to Definition" can open it.
export const BUILTIN_DOCUMENTS: readonly BuiltinDocument[] = [
  { uri: BUILTIN_LIBRARY_URI, text: builtins },
  { uri: BUILTIN_EXCEPTIONS_URI, text: BUILTIN_EXCEPTIONS },
];

export class CrmscriptWorkspaceManager extends DefaultWorkspaceManager {
  private documentFactory: LangiumDocumentFactory;

  constructor(services: LangiumSharedCoreServices) {
    super(services);
    this.documentFactory = services.workspace.LangiumDocumentFactory;
  }

  // Classes come only with the language, through the built-in library, so definition files in
  // the workspace are neither scanned at startup nor picked up by the file watcher.
  override shouldIncludeEntry(entry: FileSystemNode): boolean {
    if (entry.isFile && entry.uri.path.endsWith(DEFINITION_EXTENSION)) {
      return false;
    }
    return super.shouldIncludeEntry(entry);
  }

  protected override async loadAdditionalDocuments(
    folders: WorkspaceFolder[],
    collector: (document: LangiumDocument<AstNode>) => void,
  ): Promise<void> {
    await super.loadAdditionalDocuments(folders, collector);
    for (const document of BUILTIN_DOCUMENTS) {
      collector(this.documentFactory.fromString(document.text, document.uri));
    }
  }
}
