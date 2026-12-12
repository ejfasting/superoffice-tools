import {
  AstNode,
  DefaultWorkspaceManager,
  LangiumDocument,
  LangiumDocumentFactory,
  LangiumSharedCoreServices,
  URI,
} from "langium";
import { WorkspaceFolder } from "vscode-languageserver";
import { builtins } from "./builtins.js";

export const BUILTIN_LIBRARY_URI = URI.parse("builtins:///library.crmscript-definition");

export class CrmscriptWorkspaceManager extends DefaultWorkspaceManager {
  private documentFactory: LangiumDocumentFactory;

  constructor(services: LangiumSharedCoreServices) {
    super(services);
    this.documentFactory = services.workspace.LangiumDocumentFactory;
  }

  protected override async loadAdditionalDocuments(
    folders: WorkspaceFolder[],
    collector: (document: LangiumDocument<AstNode>) => void,
  ): Promise<void> {
    await super.loadAdditionalDocuments(folders, collector);
    // Load our library using the `builtin` URI schema
    collector(this.documentFactory.fromString(builtins, BUILTIN_LIBRARY_URI));
  }
}
