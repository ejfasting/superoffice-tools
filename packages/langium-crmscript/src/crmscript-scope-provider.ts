import { DefaultScopeProvider, EMPTY_SCOPE, type ReferenceInfo, type Scope } from "langium";
import { isMemberCall } from "./generated/ast.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import type { BuiltinClasses } from "./builtin/builtin-classes.js";
import { isClassType, isEnumType } from "./type-system/descriptions.js";
import { inferType } from "./type-system/infer.js";

// The name after a dot resolves among the members of the class or enum before the dot, which Langium's
// default scope never sees because they are not top-level elements.
export class CrmscriptScopeProvider extends DefaultScopeProvider {
  private readonly builtinClasses: BuiltinClasses;

  constructor(services: CrmscriptServices) {
    super(services);
    this.builtinClasses = services.types.BuiltinClasses;
  }

  override getScope(context: ReferenceInfo): Scope {
    const memberCall = context.container;
    if (context.property !== "element" || !isMemberCall(memberCall) || !memberCall.previous) {
      return super.getScope(context);
    }
    const previousType = inferType(memberCall.previous, {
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
