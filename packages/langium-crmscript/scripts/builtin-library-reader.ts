/**
 * Reads a definition library into what the comparison needs: classes with their constructors,
 * methods and doc comments, enums with their values, and the global functions.
 */
import { EmptyFileSystem, type AstNode } from "langium";
import { createCrmscriptServices } from "../src/crmscript-module.js";
import {
  isClass,
  isEnum,
  isGlobals,
  type DefinitionModel,
  type Globals,
  type MethodMember,
  type Parameter,
} from "../src/generated/ast.js";

export const GLOBALS = "(global functions)";

export interface Signature {
  readonly returnType: string;
  readonly parameterTypes: readonly string[];
  readonly parameterNames: readonly string[];
  readonly doc: string;
}

export interface Owner {
  readonly constructors: readonly string[];
  readonly methods: ReadonlyMap<string, readonly Signature[]>;
  readonly doc: string;
}

export interface Library {
  /** Classes keyed by name; the global functions sit under {@link GLOBALS}. */
  readonly owners: ReadonlyMap<string, Owner>;
  readonly enums: ReadonlyMap<string, ReadonlyMap<string, string>>;
}

const services = await createCrmscriptServices(EmptyFileSystem);
const parser = services.Definition.parser.LangiumParser;
const comments = services.Definition.documentation.CommentProvider;

function docOf(node: AstNode): string {
  return (comments.getComment(node) ?? "").replace(/[\s*/]+/g, " ").trim();
}

function typeText(name: string | undefined, array: boolean, arrayOfArray: boolean): string {
  return (name ?? "?") + (array ? "[]" : "") + (arrayOfArray ? "[]" : "");
}

function parameterType(parameter: Parameter): string {
  return typeText(parameter.type.$refText, parameter.array, parameter.arrayOfArray);
}

function signatureOf(member: MethodMember | Globals): Signature {
  return {
    returnType: typeText(member.returnType.$refText, member.array, member.arrayOfArray),
    parameterTypes: member.parameters.map(parameterType),
    parameterNames: member.parameters.map((parameter) => parameter.name),
    doc: docOf(member),
  };
}

function groupByName(members: readonly (MethodMember | Globals)[]): Map<string, Signature[]> {
  const methods = new Map<string, Signature[]>();
  for (const member of members) {
    methods.set(member.name, [...(methods.get(member.name) ?? []), signatureOf(member)]);
  }
  return methods;
}

export function readLibrary(text: string): Library {
  const result = parser.parse<DefinitionModel>(text);
  if (result.lexerErrors.length > 0 || result.parserErrors.length > 0) {
    throw new Error("The library does not parse; run the generated library test first.");
  }
  const owners = new Map<string, Owner>();
  const enums = new Map<string, Map<string, string>>();
  const elements = result.value.definitionelements;
  for (const element of elements) {
    if (isClass(element)) {
      owners.set(element.name, {
        constructors: element.constructors.map((c) => c.parameters.map(parameterType).join(", ")),
        methods: groupByName(element.members.filter((m) => m.$type === "MethodMember")),
        doc: docOf(element),
      });
    } else if (isEnum(element)) {
      enums.set(element.name, new Map(element.enumMembers.map((m) => [m.name, m.value])));
    }
  }
  owners.set(GLOBALS, {
    constructors: [],
    methods: groupByName(elements.filter(isGlobals)),
    doc: "",
  });
  return { owners, enums };
}
