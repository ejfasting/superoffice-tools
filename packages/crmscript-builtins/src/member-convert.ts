import type { DocfxItem } from "./docfx-yaml.js";
import { parseSignature } from "./signature.js";
import { formatTypeName, parseTypeName, type KnownTypes, type TypeName } from "./type-names.js";

export interface ParameterDefinition {
  readonly type: string;
  readonly name: string;
}

export interface MethodDefinition {
  readonly name: string;
  readonly returnType: string;
  readonly parameters: readonly ParameterDefinition[];
  readonly summary: string | undefined;
}

export interface ConstructorDefinition {
  readonly parameters: readonly ParameterDefinition[];
  readonly summary: string | undefined;
}

/** What converting one member needs besides the item: type lookup and where to report problems. */
export interface MemberContext {
  readonly types: KnownTypes;
  /** Type names that no class defines; the library adds an empty class for each. */
  readonly unresolved: Set<string>;
  readonly warn: (message: string) => void;
}

/**
 * Trims the blank lines DocFX puts around text and writes `&quot;` as a plain quote, which the
 * documentation escapes without need. An empty or missing summary gives undefined.
 */
export function cleanSummary(summary: string | undefined): string | undefined {
  const text = summary?.trim().replace(/&quot;/g, '"');
  return text ? text : undefined;
}

/** The type as the definitions write it if a class has that name, else as the documentation wrote it. */
function typeKey(type: TypeName | undefined, context: MemberContext): string {
  if (!type) {
    return "?";
  }
  return formatTypeName(context.types.resolve(type) ?? type);
}

function finalType(
  candidates: readonly (TypeName | undefined)[],
  context: MemberContext,
  where: string,
): string {
  for (const candidate of candidates) {
    const resolved = candidate && context.types.resolve(candidate);
    if (resolved) {
      return formatTypeName(resolved);
    }
  }
  const raw = candidates.find((candidate) => candidate !== undefined);
  if (!raw) {
    context.warn(`${where}: no type; using Void.`);
    return "Void";
  }
  context.unresolved.add(raw.base);
  return formatTypeName(raw);
}

interface ParameterList {
  readonly source: string;
  readonly types: readonly (TypeName | undefined)[];
  readonly names: readonly (string | undefined)[];
}

/** The types between the parentheses of a uid: `HTTP.addHeader(String,String)`. A uid without them has none. */
function uidList(uid: string): ParameterList {
  const inside = /\((.*)\)\s*$/s.exec(uid)?.[1] ?? "";
  const parts = inside.split(",").filter((part) => part.trim() !== "");
  return { source: "uid", types: parts.map((part) => parseTypeName(part)), names: [] };
}

function candidateLists(item: DocfxItem): ParameterList[] {
  const declared = item.syntax?.parameters ?? [];
  const lists = [
    uidList(item.uid),
    {
      source: "parameter list",
      types: declared.map((parameter) => parseTypeName(parameter.type)),
      names: declared.map((parameter) => parameter.id),
    },
  ];
  const signature = parseSignature(item.syntax?.content).parameters;
  if (signature) {
    lists.push({
      source: "signature",
      types: signature.map((parameter) => parameter.type),
      names: signature.map((parameter) => parameter.name),
    });
  }
  return lists;
}

/**
 * The documentation states a member's parameters three times: in the uid, in the parameter list
 * and in the signature text, and each of them is wrong somewhere. The list that another one agrees
 * with wins; when all disagree, the signature wins, as it is the one written for readers.
 */
function chooseList(
  lists: readonly ParameterList[],
  context: MemberContext,
  where: string,
): ParameterList {
  const key = (list: ParameterList): string =>
    list.types.map((type) => typeKey(type, context)).join(",");
  const agreed = lists.find((list, index) =>
    lists.some((other, j) => j !== index && key(other) === key(list)),
  );
  const chosen = agreed ?? lists.find((list) => list.source === "signature") ?? lists[0];
  if (!chosen) {
    return { source: "none", types: [], names: [] };
  }
  const disagreeing = lists.filter((list) => key(list) !== key(chosen));
  if (disagreeing.length > 0) {
    const others = disagreeing.map((list) => `${list.source} (${key(list)})`).join(", ");
    context.warn(`${where}: using the ${chosen.source} (${key(chosen)}) over ${others}.`);
  }
  return chosen;
}

/** Names come from the signature text when it fits, since the parameter list often copies a neighbour's. */
function namesBySource(lists: readonly ParameterList[], index: number): string | undefined {
  const order = ["signature", "parameter list"];
  return order
    .map((source) => lists.find((list) => list.source === source)?.names[index])
    .find((name) => name !== undefined);
}

export function convertParameters(item: DocfxItem, context: MemberContext): ParameterDefinition[] {
  const lists = candidateLists(item);
  const chosen = chooseList(lists, context, item.uid);
  const sameLength = lists.filter((list) => list.types.length === chosen.types.length);
  return chosen.types.map((type, index) => ({
    type: finalType(
      [type, ...sameLength.map((list) => list.types[index])],
      context,
      `${item.uid} parameter ${index}`,
    ),
    name: namesBySource(sameLength, index) ?? `p${index}`,
  }));
}

/**
 * The return type from the signature text, or from the uid when the signature has none. When the
 * two differ only in `[]`, the array wins: dropping the brackets is the usual typo.
 */
function chooseReturnType(item: DocfxItem, context: MemberContext): string {
  const fromSignature = parseSignature(item.syntax?.content).returnType;
  const fromUid = parseTypeName(item.syntax?.returnType);
  const signature = fromSignature && context.types.resolve(fromSignature);
  const uid = fromUid && context.types.resolve(fromUid);
  if (signature && uid && formatTypeName(signature) !== formatTypeName(uid)) {
    const preferUid = signature.base === uid.base && uid.arrayDepth > signature.arrayDepth;
    const [chosen, other] = preferUid ? [uid, signature] : [signature, uid];
    context.warn(
      `${item.uid} return: using ${formatTypeName(chosen)} over ${formatTypeName(other)}.`,
    );
    return formatTypeName(chosen);
  }
  return finalType([fromSignature, fromUid], context, `${item.uid} return`);
}

export function convertMethod(item: DocfxItem, context: MemberContext): MethodDefinition {
  const name = item.name.split("(")[0]?.trim() ?? "";
  return {
    name: /^[A-Za-z_]\w*$/.test(name) ? name : (parseSignature(item.syntax?.content).name ?? name),
    returnType: chooseReturnType(item, context),
    parameters: convertParameters(item, context),
    summary: cleanSummary(item.summary),
  };
}

export function convertConstructor(item: DocfxItem, context: MemberContext): ConstructorDefinition {
  return { parameters: convertParameters(item, context), summary: cleanSummary(item.summary) };
}
