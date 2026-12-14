import {
  DefaultScopeProvider,
  EMPTY_SCOPE,
  type AstNode,
  type AstNodeDescription,
  type ReferenceInfo,
  type Scope,
} from "langium";
import { isMemberCall, type MemberCall } from "./generated/ast.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import type { BuiltinClasses } from "./builtin/builtin-classes.js";
import { isClassType, isEnumType } from "./type-system/descriptions.js";
import { inferType, type InferenceContext } from "./type-system/infer.js";
import { fittingSignature, inferCall, isCallable, overloadsOf } from "./type-system/call.js";

// The name after a dot resolves among the members of the class or enum before the dot, which Langium's
// default scope never sees because they are not top-level elements. A called name resolves to the
// overload whose parameters fit the arguments, or to the first overload when none fits.
export class CrmscriptScopeProvider extends DefaultScopeProvider {
  private readonly builtinClasses: BuiltinClasses;

  constructor(services: CrmscriptServices) {
    super(services);
    this.builtinClasses = services.types.BuiltinClasses;
  }

  override getScope(context: ReferenceInfo): Scope {
    const memberCall = context.container;
    if (context.property !== "element" || !isMemberCall(memberCall)) {
      return super.getScope(context);
    }
    const scope = memberCall.previous
      ? this.memberScope(memberCall.previous)
      : super.getScope(context);
    return memberCall.explicitOperationCall ? this.overloadScope(scope, memberCall) : scope;
  }

  private memberScope(previous: AstNode): Scope {
    const previousType = inferType(previous, this.inferenceContext());
    if (isEnumType(previousType)) {
      return this.createScopeForNodes(previousType.literal.enumMembers);
    }
    if (!isClassType(previousType) || previousType.dimensions > 0) {
      return EMPTY_SCOPE;
    }
    return this.createScopeForNodes(previousType.literal.members);
  }

  private overloadScope(scope: Scope, call: MemberCall): Scope {
    return {
      getElement: (name) => this.chooseOverload(scope.getElement(name), call),
      getElements: (name) => scope.getElements(name),
      getAllElements: () => scope.getAllElements(),
    };
  }

  private chooseOverload(
    description: AstNodeDescription | undefined,
    call: MemberCall,
  ): AstNodeDescription | undefined {
    const first = description?.node;
    if (!description || !isCallable(first)) {
      return description;
    }
    const overloads = overloadsOf(first);
    if (overloads.length < 2) {
      return description;
    }
    const { signatures, args } = inferCall(
      overloads.map((overload) => overload.parameters),
      call.arguments,
      this.inferenceContext(),
    );
    const chosen = overloads[fittingSignature(signatures, args) ?? 0];
    return chosen === first
      ? description
      : this.descriptions.createDescription(chosen, chosen.name);
  }

  private inferenceContext(): InferenceContext {
    return {
      cache: new Map(),
      classNamed: (name) => this.builtinClasses.classNamed(name),
    };
  }
}
