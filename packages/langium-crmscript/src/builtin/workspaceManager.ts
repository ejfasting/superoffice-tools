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
import { builtins } from "./builtins.js";

const DEFINITION_EXTENSION = ".crmscript-definition";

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
    // Load our library using the `builtin` URI schema
    collector(
      this.documentFactory.fromString(
        builtins,
        URI.parse("builtins:///library.crmscript-definition"),
      ),
    );
  }
}
