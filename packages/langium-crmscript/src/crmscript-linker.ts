import {
  DefaultLinker,
  isLinkingError,
  type AstNodeDescription,
  type AstNodeDescriptionProvider,
  type LinkingError,
  type ReferenceInfo,
} from "langium";
import { isMemberCall, type MemberCall } from "./generated/ast.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import type { BuiltinClasses } from "./builtin/builtin-classes.js";
import type { InferenceContext } from "./type-system/infer.js";
import { fittingSignature, inferCall, isCallable, overloadsOf } from "./type-system/call.js";

// A called name links to the overload whose parameters fit the arguments, or to the first overload
// when none fits, so the validator reports one "No overload…" error instead of an unresolved name.
export class CrmscriptLinker extends DefaultLinker {
  private readonly builtinClasses: BuiltinClasses;
  private readonly descriptions: AstNodeDescriptionProvider;

  constructor(services: CrmscriptServices) {
    super(services);
    this.builtinClasses = services.types.BuiltinClasses;
    this.descriptions = services.workspace.AstNodeDescriptionProvider;
  }

  override getCandidate(refInfo: ReferenceInfo): AstNodeDescription | LinkingError {
    const candidate = super.getCandidate(refInfo);
    const call = refInfo.container;
    if (
      isLinkingError(candidate) ||
      refInfo.property !== "element" ||
      !isMemberCall(call) ||
      !call.explicitOperationCall
    ) {
      return candidate;
    }
    return this.chooseOverload(candidate, call);
  }

  private chooseOverload(first: AstNodeDescription, call: MemberCall): AstNodeDescription {
    const declaration = first.node;
    if (!isCallable(declaration)) {
      return first;
    }
    const overloads = overloadsOf(declaration);
    if (overloads.length < 2) {
      return first;
    }
    const { signatures, args } = inferCall(
      overloads.map((overload) => overload.parameters),
      call.arguments,
      this.inferenceContext(),
    );
    const chosen = overloads[fittingSignature(signatures, args) ?? 0];
    return chosen === declaration
      ? first
      : this.descriptions.createDescription(chosen, chosen.name);
  }

  private inferenceContext(): InferenceContext {
    return {
      cache: new Map(),
      classNamed: (name) => this.builtinClasses.classNamed(name),
    };
  }
}
