import {
  AstUtils,
  DefaultScopeProvider,
  EMPTY_SCOPE,
  MultiMapScope,
  type AstNode,
  type AstNodeDescription,
  type ReferenceInfo,
  type Scope,
  type Stream,
} from "langium";
import { ExceptionVariable, isMemberCall, isStruct, isTryCatchStatement } from "./generated/ast.js";
import { BUILTIN_EXCEPTIONS_URI } from "./builtin/builtin-exceptions.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import { isClassType, isEnumType } from "./type-system/descriptions.js";
import { inferType, type InferenceContext } from "./type-system/infer.js";
import { isThisReference } from "./type-system/struct-use.js";
import { isDeclaredBefore } from "./declaration-order.js";

// The name after a dot resolves among the members of the class, struct or enum before the dot,
// which Langium's default scope never sees because they are not top-level elements. Inside the
// struct itself, only the members declared before the use resolve. `this` is the struct that holds
// it, as in Lox's scope provider. Any other name resolves as in Langium's default scope, among the
// declarations that come before it, except that the innermost level that declares a name hides
// that name further out. The `error` and `errorLocation` variables are visible only in a catch
// block, as the level just outside the block's own names, so a name declared before the try does
// not hide them. Which overload a call links to is the linker's choice (`CrmscriptLinker`).
export class CrmscriptScopeProvider extends DefaultScopeProvider {
  private readonly inferenceContext: InferenceContext;

  constructor(services: CrmscriptServices) {
    super(services);
    this.inferenceContext = services.types.InferenceContext;
  }

  override getScope(context: ReferenceInfo): Scope {
    const memberCall = context.container;
    if (context.property !== "element" || !isMemberCall(memberCall)) {
      return this.declaredScope(context);
    }
    if (memberCall.previous) {
      return this.memberScope(memberCall.previous, memberCall);
    }
    // The scope offers `this` as written, since its case may differ.
    if (isThisReference(memberCall)) {
      return this.thisScope(memberCall, context.reference.$refText);
    }
    return this.declaredScope(context);
  }

  private thisScope(reference: AstNode, name: string): Scope {
    const struct = AstUtils.getContainerOfType(reference, isStruct);
    if (!struct) {
      return EMPTY_SCOPE;
    }
    return this.createScope([this.descriptions.createDescription(struct, name)]);
  }

  // Repeats DefaultScopeProvider.getScope, which offers no hook to filter the local symbols, and
  // keeps only the names declared before the reference. Shadowing also applies to `getElements`,
  // which gives a call's overloads, so a script function does not mix with a global of the same name.
  private declaredScope(context: ReferenceInfo): Scope {
    const referenceType = this.reflection.getReferenceType(context);
    const localSymbols = AstUtils.getDocument(context.container).localSymbols;
    const isOfType = (description: AstNodeDescription): boolean =>
      this.reflection.isSubtype(description.type, referenceType);
    const visible = (description: AstNodeDescription): boolean =>
      isOfType(description) &&
      (!description.node || isDeclaredBefore(description.node, context.container));
    const scopes: Stream<AstNodeDescription>[] = [];
    for (let node: AstNode | undefined = context.container; node; node = node.$container) {
      if (localSymbols?.has(node)) {
        scopes.push(localSymbols.getStream(node).filter(visible));
      }
      if (isCatchHandler(node)) {
        scopes.push(this.exceptionVariables().filter(isOfType));
      }
    }
    return scopes.reduceRight<Scope>(
      (outer, local) => this.createScope(local, outer, { concatOuterScope: false }),
      this.getGlobalScope(referenceType, context),
    );
  }

  // Repeats DefaultScopeProvider.getGlobalScope, which offers no hook to leave elements out: the
  // exception variables are not global, `declaredScope` offers them in a catch block.
  protected override getGlobalScope(referenceType: string, _context: ReferenceInfo): Scope {
    return this.globalScopeCache.get(
      referenceType,
      () =>
        new MultiMapScope(
          this.indexManager
            .allElements(referenceType)
            .filter((description) => !this.isExceptionVariable(description)),
        ),
    );
  }

  private isExceptionVariable(description: AstNodeDescription): boolean {
    return this.reflection.isSubtype(description.type, ExceptionVariable.$type);
  }

  private exceptionVariables(): Stream<AstNodeDescription> {
    return this.indexManager.allElements(
      ExceptionVariable.$type,
      new Set([BUILTIN_EXCEPTIONS_URI.toString()]),
    );
  }

  private memberScope(previous: AstNode, reference: AstNode): Scope {
    const previousType = inferType(previous, this.inferenceContext);
    if (isEnumType(previousType)) {
      return this.createScopeForNodes(previousType.literal.enumMembers);
    }
    if (!isClassType(previousType) || previousType.dimensions > 0) {
      return EMPTY_SCOPE;
    }
    if (isStruct(previousType.literal)) {
      const members = previousType.literal.members;
      return this.createScopeForNodes(members.filter((m) => isDeclaredBefore(m, reference)));
    }
    return this.createScopeForNodes(previousType.literal.members);
  }
}

function isCatchHandler(node: AstNode): boolean {
  return isTryCatchStatement(node.$container) && node.$container.catchBlock === node;
}
