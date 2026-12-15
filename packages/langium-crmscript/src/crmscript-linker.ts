import {
  DefaultLinker,
  isLinkingError,
  type AstNodeDescription,
  type LinkingError,
  type ReferenceInfo,
} from "langium";
import { isMemberCall, isStruct, type MemberCall } from "./generated/ast.js";
import type { CrmscriptServices } from "./crmscript-module.js";
import type { InferenceContext } from "./type-system/infer.js";
import {
  fittingSignature,
  inferCall,
  isCallable,
  overloadsAmong,
} from "./type-system/call-arguments.js";

// A called name links to the overload whose parameters fit the arguments, or to the first overload
// when none fits, so the validator reports one "No overload…" error instead of an unresolved name.
// The overloads are among the scope's candidates (`getCandidates`). A struct cannot be called, so a
// call to a struct's name links to a function of that name, such as the one that builds it.
export class CrmscriptLinker extends DefaultLinker {
  private readonly inferenceContext: InferenceContext;

  constructor(services: CrmscriptServices) {
    super(services);
    this.inferenceContext = services.types.InferenceContext;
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
    const declaration = this.loadAstNode(first);
    const candidates = this.getCandidates(refInfo);
    if (!(isCallable(declaration) || isStruct(declaration)) || isLinkingError(candidates)) {
      return first;
    }
    const nodes = candidates.flatMap((description) => this.loadAstNode(description) ?? []);
    const overloads = overloadsAmong(nodes);
    if (overloads.length === 0 || (overloads.length === 1 && overloads[0] === declaration)) {
      return first;
    }
    const { signatures, args } = inferCall(
      overloads.map((overload) => overload.parameters),
      call.arguments,
      this.inferenceContext,
    );
    const chosen = overloads[fittingSignature(signatures, args) ?? 0];
    return candidates.find((description) => this.loadAstNode(description) === chosen) ?? first;
  }
}
