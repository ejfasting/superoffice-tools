import { AstUtils, DocumentCache, type AstNode } from "langium";
import type { CrmscriptServices } from "./crmscript-module.js";
import type { TypeDescription } from "./type-system/descriptions.js";
import type { TypeCache } from "./type-system/infer.js";

// A node's type is kept with the node's own document and dropped when that document changes. A
// script that is only relinked keeps its types: scripts export no names, so a relinked script links
// to the same declarations again, and the built-in definitions never change while the server runs.
// A node outside any document is not cached.
export class InferenceCache implements TypeCache {
  private readonly cache: DocumentCache<AstNode, TypeDescription>;

  constructor(services: CrmscriptServices) {
    this.cache = new DocumentCache(services.shared);
  }

  get(node: AstNode): TypeDescription | undefined {
    const document = documentOf(node);
    return document === undefined ? undefined : this.cache.get(document, node);
  }

  set(node: AstNode, type: TypeDescription): void {
    const document = documentOf(node);
    if (document !== undefined) this.cache.set(document, node, type);
  }

  delete(node: AstNode): void {
    const document = documentOf(node);
    if (document !== undefined) this.cache.delete(document, node);
  }
}

function documentOf(node: AstNode): string | undefined {
  return AstUtils.findRootNode(node).$document?.uri.toString();
}
