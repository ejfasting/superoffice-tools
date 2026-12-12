import type { DocfxFile, DocfxItem } from "./docfx-yaml.js";
import {
  cleanSummary,
  convertConstructor,
  convertMethod,
  type ConstructorDefinition,
  type MemberContext,
  type MethodDefinition,
} from "./member-convert.js";
import { KnownTypes } from "./type-names.js";

export interface ClassDefinition {
  readonly name: string;
  readonly summary: string | undefined;
  readonly constructors: readonly ConstructorDefinition[];
  readonly methods: readonly MethodDefinition[];
}

export interface EnumMemberDefinition {
  readonly name: string;
  readonly value: number;
  readonly summary: string | undefined;
}

export interface EnumDefinition {
  readonly name: string;
  readonly summary: string | undefined;
  readonly members: readonly EnumMemberDefinition[];
}

export interface NamespaceDefinition {
  /** The part after `CRMScript.`, such as `Native`. */
  readonly name: string;
  readonly classes: readonly ClassDefinition[];
  readonly enums: readonly EnumDefinition[];
}

export interface BuiltinLibrary {
  readonly namespaces: readonly NamespaceDefinition[];
  /** The global functions, which the documentation lists as methods of `Global.Void`. */
  readonly globals: readonly MethodDefinition[];
  /** Type names that are referred to but not defined; each gets an empty class. */
  readonly unresolved: readonly string[];
  readonly skippedFiles: readonly string[];
  readonly warnings: readonly string[];
}

export interface SourceFile {
  readonly name: string;
  readonly file: DocfxFile;
}

/** Array and Struct describe syntax, not classes: the grammar handles them. */
const SKIPPED_NAMESPACES: ReadonlySet<string> = new Set(["DataStructure"]);

/** Enums get this prefix so they cannot clash with a class of the same name. */
const ENUM_PREFIX = "NS";

const GLOBALS_CLASS = { namespace: "Global", name: "Void" } as const;

interface TypeFile {
  readonly namespace: string;
  readonly top: DocfxItem;
  readonly members: readonly DocfxItem[];
}

function namespaceOf(uid: string): string {
  return uid.split(".")[1] ?? "";
}

const IDENTIFIER = /^[A-Za-z_]\w*$/;

/**
 * Class, enum and namespace names become file and import names under `data/`, so a name that is
 * not a plain identifier is skipped rather than written.
 */
function toTypeFile(source: SourceFile): TypeFile | undefined {
  const [top, ...members] = source.file.items;
  if (!top || (top.type !== "Class" && top.type !== "Enum")) {
    return undefined;
  }
  const namespace = namespaceOf(top.uid);
  if (
    SKIPPED_NAMESPACES.has(namespace) ||
    !IDENTIFIER.test(namespace) ||
    !IDENTIFIER.test(top.name)
  ) {
    return undefined;
  }
  return { namespace, top, members };
}

function convertClass(typeFile: TypeFile, context: MemberContext): ClassDefinition {
  const ofType = (type: string): DocfxItem[] =>
    typeFile.members.filter((item) => item.type === type);
  for (const item of typeFile.members) {
    if (item.type !== "Constructor" && item.type !== "Method") {
      context.warn(`${item.uid}: ${item.type} members are not supported; skipped.`);
    }
  }
  return {
    name: typeFile.top.name,
    summary: cleanSummary(typeFile.top.summary),
    constructors: ofType("Constructor").map((item) => convertConstructor(item, context)),
    methods: ofType("Method").map((item) => convertMethod(item, context)),
  };
}

/**
 * The documentation gives a member's value only at the start of its summary ("1: Started"), and
 * most members have none. Those get 0, as the grammar needs a value.
 */
function convertEnumMember(item: DocfxItem): EnumMemberDefinition & { hasValue: boolean } {
  const summary = cleanSummary(item.summary);
  const value = /^(-?\d+)\s*:/.exec(summary ?? "")?.[1];
  return { name: item.name, value: Number(value ?? 0), summary, hasValue: value !== undefined };
}

function convertEnum(typeFile: TypeFile, context: MemberContext): EnumDefinition {
  const members = typeFile.members.map(convertEnumMember);
  const withoutValue = members.filter((member) => !member.hasValue).length;
  if (withoutValue > 0) {
    context.warn(
      `${typeFile.top.uid}: ${withoutValue} of ${members.length} members have no value; using 0.`,
    );
  }
  return {
    name: ENUM_PREFIX + typeFile.top.name,
    summary: cleanSummary(typeFile.top.summary),
    members: members.map(({ name, value, summary }) => ({ name, value, summary })),
  };
}

function knownTypes(typeFiles: readonly TypeFile[]): KnownTypes {
  const classNames = typeFiles
    .filter((file) => file.top.type === "Class")
    .map((file) => file.top.name);
  const enumNames = typeFiles
    .filter((file) => file.top.type === "Enum")
    .flatMap((file) => [file.top.name, ENUM_PREFIX + file.top.name]);
  return new KnownTypes(classNames, new Set(enumNames));
}

function groupByNamespace(
  typeFiles: readonly TypeFile[],
  context: MemberContext,
): NamespaceDefinition[] {
  const names = [...new Set(typeFiles.map((file) => file.namespace))].sort();
  return names.map((name) => {
    const inNamespace = typeFiles
      .filter((file) => file.namespace === name)
      .sort((a, b) => a.top.name.localeCompare(b.top.name, "en"));
    return {
      name,
      classes: inNamespace
        .filter((f) => f.top.type === "Class")
        .map((f) => convertClass(f, context)),
      enums: inNamespace.filter((f) => f.top.type === "Enum").map((f) => convertEnum(f, context)),
    };
  });
}

/** Moves the methods of `Global.Void` out to the global functions, leaving an empty `Void` class. */
function splitGlobals(namespaces: readonly NamespaceDefinition[]): {
  namespaces: NamespaceDefinition[];
  globals: readonly MethodDefinition[];
} {
  let globals: readonly MethodDefinition[] = [];
  const result = namespaces.map((namespace) => {
    if (namespace.name !== GLOBALS_CLASS.namespace) {
      return namespace;
    }
    const classes = namespace.classes.map((definition) => {
      if (definition.name !== GLOBALS_CLASS.name) {
        return definition;
      }
      globals = definition.methods;
      return { ...definition, methods: [] };
    });
    return { ...namespace, classes };
  });
  return { namespaces: result, globals };
}

export function convertLibrary(sources: readonly SourceFile[]): BuiltinLibrary {
  const typeFiles: TypeFile[] = [];
  const skippedFiles: string[] = [];
  for (const source of sources) {
    const typeFile = toTypeFile(source);
    if (typeFile) {
      typeFiles.push(typeFile);
    } else {
      skippedFiles.push(source.name);
    }
  }
  const warnings: string[] = [];
  const context: MemberContext = {
    types: knownTypes(typeFiles),
    unresolved: new Set(),
    warn: (message) => warnings.push(message),
  };
  const { namespaces, globals } = splitGlobals(groupByNamespace(typeFiles, context));
  return {
    namespaces,
    globals,
    unresolved: [...context.unresolved].sort(),
    skippedFiles: skippedFiles.sort(),
    warnings,
  };
}
