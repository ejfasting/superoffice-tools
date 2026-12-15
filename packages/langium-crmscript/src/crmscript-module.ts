import {
  AstUtils,
  DeepPartial,
  DocumentCache,
  LangiumSharedCoreServices,
  type AstNode,
  type Module,
  inject,
} from "langium";
import {
  createDefaultModule,
  createDefaultSharedModule,
  type DefaultSharedModuleContext,
  type LangiumServices,
  type LangiumSharedServices,
  type PartialLangiumServices,
} from "langium/lsp";
import {
  CrmscriptDefinitionGeneratedModule,
  CrmscriptGeneratedSharedModule,
  CrmscriptImplementationGeneratedModule,
} from "./generated/module.js";
import { CrmscriptValidator, registerValidationChecks } from "./crmscript-validator.js";
import { CrmscriptScopeProvider } from "./crmscript-scope-provider.js";
import { CrmscriptLinker } from "./crmscript-linker.js";
import { CrmscriptScopeComputation } from "./crmscript-scope-computation.js";
import { CrmscriptSemanticTokenProvider } from "./crmscript-semantic-token-provider.js";
import { CrmscriptWorkspaceManager } from "./builtin/workspace-manager.js";
import { BuiltinClasses } from "./builtin/builtin-classes.js";
import { CrmscriptDocumentFactory } from "./includes/crmscript-document-factory.js";
import { WorkspaceIncludeHost } from "./includes/workspace-include-host.js";
import type { InferenceContext, TypeCache } from "./type-system/infer.js";
import type { TypeDescription } from "./type-system/descriptions.js";
export type CrmscriptSharedServices = LangiumSharedServices;

const CrmscriptSharedModule: Module<
  CrmscriptSharedServices,
  DeepPartial<CrmscriptSharedServices>
> = {
  workspace: {
    WorkspaceManager: (services: LangiumSharedCoreServices) =>
      new CrmscriptWorkspaceManager(services),
    LangiumDocumentFactory: (services: LangiumSharedServices) =>
      new CrmscriptDocumentFactory(services, new WorkspaceIncludeHost(services)),
  },
};

/**
 * Declaration of custom services - add your own service classes here.
 */
export interface CrmscriptAddedServices {
  validation: {
    CrmscriptValidator: CrmscriptValidator;
  };
  types: {
    BuiltinClasses: BuiltinClasses;
    InferenceContext: InferenceContext;
  };
}

/**
 * Union of Langium default services and your custom services - use this as constructor parameter
 * of custom service classes.
 */
export type CrmscriptServices = LangiumServices & CrmscriptAddedServices;

/**
 * Dependency injection module that overrides Langium default services and contributes the
 * declared custom services. The Langium defaults can be partially specified to override only
 * selected services, while the custom services must be fully specified.
 */
export const CrmscriptModule: Module<
  CrmscriptServices,
  PartialLangiumServices & CrmscriptAddedServices
> = {
  validation: {
    CrmscriptValidator: (services) =>
      new CrmscriptValidator(services.types.InferenceContext, services.references.Linker),
  },
  references: {
    ScopeProvider: (services) => new CrmscriptScopeProvider(services),
    Linker: (services) => new CrmscriptLinker(services),
  },
  types: {
    BuiltinClasses: (services) => new BuiltinClasses(services.shared.workspace.IndexManager),
    InferenceContext: (services) => ({
      cache: documentTypeCache(new DocumentCache(services.shared)),
      classNamed: (name) => services.types.BuiltinClasses.classNamed(name),
    }),
  },
};

// A node's type is kept with the node's own document and dropped when that document changes. A
// script that is only relinked keeps its types: scripts export no names, so a relinked script links
// to the same declarations again, and the built-in definitions never change while the server runs.
// A node outside any document is not cached.
function documentTypeCache(cache: DocumentCache<AstNode, TypeDescription>): TypeCache {
  const documentOf = (node: AstNode): string | undefined =>
    AstUtils.findRootNode(node).$document?.uri.toString();
  return {
    get: (node) => {
      const document = documentOf(node);
      return document === undefined ? undefined : cache.get(document, node);
    },
    set: (node, type) => {
      const document = documentOf(node);
      if (document !== undefined) cache.set(document, node, type);
    },
    delete: (node) => {
      const document = documentOf(node);
      if (document !== undefined) cache.delete(document, node);
    },
  };
}

/**
 * Services for `.crmscript` documents only. Definition documents keep the default scope
 * computation, so the built-in classes, enums and global functions stay visible everywhere.
 * They also get no semantic tokens: only generated built-in definitions use that language, and
 * the TextMate grammar already colours its keywords.
 */
const CrmscriptImplementationModule: Module<CrmscriptServices, PartialLangiumServices> = {
  references: {
    ScopeComputation: (services) => new CrmscriptScopeComputation(services),
  },
  lsp: {
    SemanticTokenProvider: (services) => new CrmscriptSemanticTokenProvider(services),
  },
};

/**
 * Create the full set of services required by Langium.
 *
 * First inject the shared services by merging two modules:
 *  - Langium default shared services
 *  - Services generated by langium-cli
 *
 * Then inject the language-specific services by merging three modules:
 *  - Langium default language-specific services
 *  - Services generated by langium-cli
 *  - Services specified in this file
 *
 * @param context Optional module context with the LSP connection
 * @returns An object wrapping the shared services and the language-specific services
 */
export async function createCrmscriptServices(context: DefaultSharedModuleContext): Promise<{
  shared: LangiumSharedServices;
  Definition: CrmscriptServices;
  Implementation: CrmscriptServices;
}> {
  const shared = inject(
    createDefaultSharedModule(context),
    CrmscriptGeneratedSharedModule,
    CrmscriptSharedModule,
  );
  const Definition = inject(
    createDefaultModule({ shared }),
    CrmscriptDefinitionGeneratedModule,
    CrmscriptModule,
  );
  const Implementation = inject(
    createDefaultModule({ shared }),
    CrmscriptImplementationGeneratedModule,
    CrmscriptModule,
    CrmscriptImplementationModule,
  );
  registerValidationChecks(Definition);
  registerValidationChecks(Implementation);
  shared.ServiceRegistry.register(Definition);
  shared.ServiceRegistry.register(Implementation);
  if (!context.connection) {
    // We don't run inside a language server
    // Therefore, initialize the configuration provider instantly
    await shared.workspace.ConfigurationProvider.initialized({});
  }
  return { shared, Definition, Implementation };
}
