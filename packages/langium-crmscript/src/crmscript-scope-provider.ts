import {
  AstUtils,
  DefaultScopeProvider,
  EMPTY_SCOPE,
  type AstNode,
  type AstNodeDescription,
  type ReferenceInfo,
  type Scope,
  type Stream,
} from "langium";
import { isMemberCall } from "./generated/ast.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import type { BuiltinClasses } from "./builtin/builtin-classes.js";
import { isClassType, isEnumType } from "./type-system/descriptions.js";
import { inferType } from "./type-system/infer.js";
import { isDeclaredBefore } from "./declaration-order.js";

// The name after a dot resolves among the members of the class or enum before the dot, which Langium's
// default scope never sees because they are not top-level elements. Any other name resolves as in
// Langium's default scope, among the declarations that come before it, except that the innermost
// level that declares a name hides that name further out. Which overload a call links
// to is the linker's choice (`CrmscriptLinker`).
export class CrmscriptScopeProvider extends DefaultScopeProvider {
  private readonly builtinClasses: BuiltinClasses;

  constructor(services: CrmscriptServices) {
    super(services);
    this.builtinClasses = services.types.BuiltinClasses;
  }

  override getScope(context: ReferenceInfo): Scope {
    const memberCall = context.container;
    if (context.property !== "element" || !isMemberCall(memberCall) || !memberCall.previous) {
      return this.declaredScope(context);
    }
    return this.memberScope(memberCall.previous);
  }

  // Repeats DefaultScopeProvider.getScope, which offers no hook to filter the local symbols, and
  // keeps only the names declared before the reference. Shadowing also applies to `getElements`,
  // which gives a call's overloads, so a script function does not mix with a global of the same name.
  private declaredScope(context: ReferenceInfo): Scope {
    const referenceType = this.reflection.getReferenceType(context);
    const localSymbols = AstUtils.getDocument(context.container).localSymbols;
    const visible = (description: AstNodeDescription): boolean =>
      this.reflection.isSubtype(description.type, referenceType) &&
      (!description.node || isDeclaredBefore(description.node, context.container));
    const scopes: Stream<AstNodeDescription>[] = [];
    for (let node: AstNode | undefined = context.container; node; node = node.$container) {
      if (localSymbols?.has(node)) {
        scopes.push(localSymbols.getStream(node).filter(visible));
      }
    }
    return scopes.reduceRight<Scope>(
      (outer, local) => this.createScope(local, outer, { concatOuterScope: false }),
      this.getGlobalScope(referenceType, context),
    );
  }

  private memberScope(previous: AstNode): Scope {
    const previousType = inferType(previous, {
      cache: new Map(),
      classNamed: (name) => this.builtinClasses.classNamed(name),
    });
    if (isEnumType(previousType)) {
      return this.createScopeForNodes(previousType.literal.enumMembers);
    }
    if (!isClassType(previousType) || previousType.dimensions > 0) {
      return EMPTY_SCOPE;
    }
    return this.createScopeForNodes(previousType.literal.members);
  }
}
