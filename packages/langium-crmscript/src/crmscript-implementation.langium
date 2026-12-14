grammar CrmscriptImplementation

import "crmscript-definition";

entry ImplementationModel returns ImplementationModel:
    (
        includes+=Include
        | languageLevels+=LanguageLevel
        | statements+=Statement
        | declarations+=Declaration
    )*;

Include returns Include:
    '#include'  file=STRING ';';

LanguageLevel returns LanguageLevel:
    '#setLanguageLevel' level=NUMBER ';';

Statement returns Statement:
    Block |
    IfStatement |
    WhileStatement |
    ForStatement |
    ReturnStatement ';' |
    BreakStatement ';' |
    ContinueStatement ';' |
    Expression ';'
;

Declaration returns Declaration:
    VariableDeclaration ';' |
    FunctionDeclaration
;

IfStatement returns IfStatement:
    'if' '(' condition=Expression ')' thenBranch=Branch
    ('else' elseBranch=Branch)?
;

// An if or else may be followed by a declaration without braces: `if (a) String s = "x";`.
// The name is visible only inside that if statement.
Branch returns Branch:
    Statement |
    VariableDeclaration ';'
;

WhileStatement returns WhileStatement:
    'while' '(' condition=Expression ')' body=Block
;

ForStatement returns ForStatement:
    'for' '(' counter=VariableDeclaration? ';' condition=Expression? ';' execution=Expression? ')' body=Block
;

ReturnStatement returns ReturnStatement:
    'return' value=Expression?
;

BreakStatement returns BreakStatement:
    {BreakStatement} 'break'
;

ContinueStatement returns ContinueStatement:
    {ContinueStatement} 'continue'
;

Block returns Block:
    '{'
    (statements+=Statement | declarations+=Declaration)*
'}'
;

VariableDeclaration returns VariableDeclaration:
    type=[Class:ID] (array?='[]' (arrayOfArray?='[]')?)? name=ID (assignment?='=' value=Expression)?
;

Expression returns Expression:
    Assignment
;

Assignment returns Expression:
    Or ({BinaryExpression.left=current} operator=('=' | '+=' | '-=') right=Assignment)?
;

Or returns Expression:
    And ({BinaryExpression.left=current} operator='||' right=And)*
;

And returns Expression:
    Comparison ({BinaryExpression.left=current} operator='&&' right=Comparison)*
;

// CRMScript does not chain comparisons: `a < b == c < d` needs parentheses.
Comparison returns Expression:
    Addition ({BinaryExpression.left=current} operator=('<' | '<=' | '>' | '>=' | '==' | '!=') right=Addition)?
;

Addition returns Expression:
    Multiplication ({BinaryExpression.left=current} operator=('+' | '-') right=Multiplication)*
;

Multiplication returns Expression:
    Unary ({BinaryExpression.left=current} operator=('*' | '/' | '%') right=Unary)*
;

Unary returns Expression:
    {UnaryExpression} operator=('!' | '-' | '+') value=Unary
    | Postfix
;

Postfix returns Expression:
    MemberCall ({PostfixExpression.value=current} operator=('++' | '--'))?
;

MemberCall returns Expression:
    Primary
	(
    // Member call with function call
        ({MemberCall.previous=current} "." element=[NamedElement:ID] (
		explicitOperationCall?='('
		(
		    arguments+=Expression (',' arguments+=Expression)*
		)?
		')')?)
    // Array element
        | ({IndexExpression.receiver=current} '[' index=Expression ']')
    )*;

Primary returns Expression:
    '(' Expression ')' |
    StringExpression |
    BooleanExpression |
    NumberExpression |
    NilExpression |
    FeatureCall
;

FeatureCall returns Expression:
    {MemberCall}
	(element=[NamedElement:ID] | element=[NamedElement:'this'])
    // Optional function call after referencing an element
    (explicitOperationCall?='('
	(
	    arguments+=Expression (',' arguments+=Expression)*
	)?
	')')?
;

NumberExpression returns NumberExpression:
    value=NUMBER;
StringExpression returns StringExpression:
    value=STRING;
BooleanExpression returns BooleanExpression:
    value?='true' | 'false';
NilExpression returns NilExpression:
    value='nil';


FunctionDeclaration returns FunctionDeclaration:
    returnType=[Class:ID] (array?='[]' (arrayOfArray?='[]')?)? name=ID '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')' body=Block
;

interface ImplementationModel {
    includes: Include[];
    languageLevels: LanguageLevel[];
    statements: Statement[];
    declarations: Declaration[];
}

interface Include {
    file: string;
}

interface LanguageLevel {
    level: string;
}

interface Block {
    statements: Statement[];
    declarations: Declaration[];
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
    condition?: Expression;
    execution?: Expression;
    body: Block;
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

type Statement = Block | IfStatement | WhileStatement | ForStatement | ReturnStatement | BreakStatement | ContinueStatement | Expression;

type Expression = BinaryExpression | UnaryExpression | PostfixExpression | MemberCall | IndexExpression | NumberExpression | StringExpression | BooleanExpression | NilExpression;

type Declaration = VariableDeclaration | FunctionDeclaration;

type Branch = Statement | VariableDeclaration;

type NamedElement = VariableDeclaration | Parameter | FunctionDeclaration | Class | MethodMember | FieldMember | Enum | EnumMember | Globals;

hidden terminal WS: /\s+/;
terminal ID: /[_a-zA-Z][\w_]*/;
terminal NUMBER returns string: /[0-9]+(\.[0-9]+|L)?/;
terminal STRING: /"(\\.|[^"\\])*"|'(\\.|[^'\\])*'/;

hidden terminal EJSCRIPT_START: /%EJSCRIPT_START%(.*?)<%/;
hidden terminal EJSCRIPT_END: /%>(.*?)%EJSCRIPT_END%/;
hidden terminal ML_COMMENT: /\/\*[\s\S]*?\*\//;
hidden terminal SL_COMMENT: /\/\/[^\n\r]*/;
