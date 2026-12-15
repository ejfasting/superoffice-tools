import {
  DefaultLinker,
  isLinkingError,
  type AstNodeDescription,
  type LinkingError,
  type ReferenceInfo,
} from "langium";
import { isMemberCall, type MemberCall } from "./generated/ast.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import type { BuiltinClasses } from "./builtin/builtin-classes.js";
import type { InferenceContext } from "./type-system/infer.js";
import {
  fittingSignature,
  inferCall,
  isCallable,
  overloadsAmong,
} from "./type-system/call-arguments.js";

// A called name links to the overload whose parameters fit the arguments, or to the first overload
// when none fits, so the validator reports one "No overload…" error instead of an unresolved name.
// The overloads are among the scope's candidates (`getCandidates`).
export class CrmscriptLinker extends DefaultLinker {
  private readonly builtinClasses: BuiltinClasses;

  constructor(services: CrmscriptServices) {
    super(services);
    this.builtinClasses = services.types.BuiltinClasses;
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
    return this.chooseOverload(candidate, refInfo, call);
  }

  private chooseOverload(
    first: AstNodeDescription,
    refInfo: ReferenceInfo,
    call: MemberCall,
  ): AstNodeDescription {
    const declaration = first.node;
    const candidates = this.getCandidates(refInfo);
    if (!isCallable(declaration) || isLinkingError(candidates)) {
      return first;
    }
    const nodes = candidates.flatMap((description) => this.loadAstNode(description) ?? []);
    const overloads = overloadsAmong(nodes);
    if (overloads.length < 2) {
      return first;
    }
    const { signatures, args } = inferCall(
      overloads.map((overload) => overload.parameters),
      call.arguments,
      this.inferenceContext(),
    );
    const chosen = overloads[fittingSignature(signatures, args) ?? 0];
    return candidates.find((description) => this.loadAstNode(description) === chosen) ?? first;
  }

  private inferenceContext(): InferenceContext {
    return {
      cache: new Map(),
      classNamed: (name) => this.builtinClasses.classNamed(name),
    };
  }
}
