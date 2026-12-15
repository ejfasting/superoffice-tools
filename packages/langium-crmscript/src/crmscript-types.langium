interface ImplementationModel {
    includes: Include[];
    languageLevels: LanguageLevel[];
    elements: ScriptElement[];
}

interface Include {
    file: string;
}

interface LanguageLevel {
    level: string;
}

interface Block {
    elements: ScriptElement[];
}

interface IfStatement {
    condition: Expression;
    thenBranch: Branch;
    elseBranch?: Branch;
}

interface WhileStatement {
    condition: Expression;
    body: Block;
}

interface ForStatement {
    counter?: VariableDeclaration;
    start?: Expression;
    condition?: Expression;
    execution?: Expression;
    body: Block;
}

interface ForeachStatement {
    variable: VariableDeclaration;
    collection: Expression;
    body: Block;
}

interface TryCatchStatement {
    tryBlock: Block;
    catchBlock: Block;
}

interface ThrowStatement {
    value: Expression;
}

interface ReturnStatement {
    value?: Expression;
}

interface FunctionDeclaration {
    returnType: @Class;
    array: boolean;
    arrayOfArray: boolean;
    name: string;
    parameters: Parameter[];
    body: Block;
}

interface BinaryExpression {
    left: Expression;
    operator: '=' | '+=' | '-=' | '||' | '&&' | '<' | '<=' | '>' | '>=' | '==' | '!=' | '+' | '-' | '*' | '/' | '%';
    right: Expression;
}

interface UnaryExpression {
    operator: '!' | '-' | '+';
    value: Expression;
}

interface PostfixExpression {
    value: Expression;
    operator: '++' | '--';
}

interface MemberCall {
    previous?: Expression;
    element: @NamedElement;
    explicitOperationCall: boolean;
    arguments: Expression[];
}

interface IndexExpression {
    receiver: Expression;
    index: Expression;
}

interface NumberExpression {
    value: string;
}

interface StringExpression {
    value: string;
}

interface BooleanExpression {
    value: boolean;
}

interface NilExpression {
    value: 'nil';
}

interface BreakStatement {
}

interface ContinueStatement {
}

interface VariableDeclaration {
    type: @Class;
    array: boolean;
    arrayOfArray: boolean;
    name: string;
    assignment: boolean;
    value?: Expression;
}

type Statement = Block | IfStatement | WhileStatement | ForStatement | ForeachStatement | TryCatchStatement | ReturnStatement | ThrowStatement | BreakStatement | ContinueStatement | Expression;

type Expression = BinaryExpression | UnaryExpression | PostfixExpression | MemberCall | IndexExpression | NumberExpression | StringExpression | BooleanExpression | NilExpression;

type Declaration = VariableDeclaration | FunctionDeclaration;

type ScriptElement = Statement | Declaration;

type Branch = Statement | VariableDeclaration;

type NamedElement = VariableDeclaration | Parameter | FunctionDeclaration | Class | MethodMember | FieldMember | Enum | EnumMember | Globals | ExceptionVariable;

interface DefinitionModel {
    definitionelements: DefinitionElement[];
}

interface Class {
    name: string;
    constructors: Constructor[];
    members: ClassMember[];
}

interface Constructor {
    parameters: Parameter[];
}

interface MethodMember {
    returnType: @Class;
    array: boolean;
    arrayOfArray: boolean;
    name: string;
    parameters: Parameter[];
}

interface Parameter {
    type: @Class;
    array: boolean;
    arrayOfArray: boolean;
    name: string;
}

interface FieldMember {
    type: @Class;
    name: string;
}

interface Enum {
    name: string;
    enumMembers: EnumMember[];
}

interface EnumMember {
    name: string;
    value: string;
}

interface Globals {
    returnType: @Class;
    array: boolean;
    arrayOfArray: boolean;
    name: string;
    parameters: Parameter[];
}

interface BuiltinExceptions {
    variables: ExceptionVariable[];
}

interface ExceptionVariable {
    type: @Class;
    name: string;
}

type DefinitionElement = Class | Enum | Globals | BuiltinExceptions;

type ClassMember = MethodMember | FieldMember;
