grammar CrmscriptImplementation

import "crmscript-terminals";
import "crmscript-types";
import "crmscript-expressions";
import "crmscript-definition";

entry ImplementationModel returns ImplementationModel:
    (
        includes+=Include
        | languageLevels+=LanguageLevel
        | elements+=ScriptElement
    )*;

Include returns Include:
    '#include'  file=STRING ';';

LanguageLevel returns LanguageLevel:
    '#setLanguageLevel' level=NUMBER ';';

ScriptElement returns ScriptElement:
    Statement | Declaration
;

Statement returns Statement:
    Block |
    IfStatement |
    WhileStatement |
    ForStatement |
    ForeachStatement |
    TryCatchStatement |
    ReturnStatement ';' |
    ThrowStatement ';' |
    BreakStatement ';' |
    ContinueStatement ';' |
    Expression ';'
;

Declaration returns Declaration:
    VariableDeclaration ';' |
    FunctionDeclaration |
    Struct
;

IfStatement returns IfStatement:
    'if' '(' condition=Expression ')' thenBranch=Branch
    ('else' elseBranch=Branch)?
;

// An if or else may be followed by a declaration without braces: `if (a) String s = "x";`.
// The name is visible only in that branch, which holds nothing but the declaration.
Branch returns Branch:
    Statement |
    VariableDeclaration ';'
;

WhileStatement returns WhileStatement:
    'while' '(' condition=Expression ')' body=Block
;

ForStatement returns ForStatement:
    'for' '(' (counter=VariableDeclaration | start=Expression)? ';' condition=Expression? ';' execution=Expression? ')' body=Block
;

ForeachStatement returns ForeachStatement:
    'foreach' '(' variable=ForeachVariable 'in' collection=Expression ')' body=Block
;

ForeachVariable returns VariableDeclaration:
    type=[TypeDeclaration:ID] name=ID
;

TryCatchStatement returns TryCatchStatement:
    'try' tryBlock=Block 'catch' catchBlock=Block
;

ThrowStatement returns ThrowStatement:
    'throw' value=Expression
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
    elements+=ScriptElement*
'}'
;

VariableDeclaration returns VariableDeclaration:
    type=[TypeDeclaration:ID] (array?=ArrayMarker (arrayOfArray?=ArrayMarker)?)? name=ID (assignment?='=' value=Expression)?
;

ArrayMarker returns string:
    '[]' | '[' NUMBER ']'
;

FunctionDeclaration returns FunctionDeclaration:
    returnType=[TypeDeclaration:ID] (array?='[]' (arrayOfArray?='[]')?)? name=ID '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')' body=Block
;

Struct returns Struct:
    'struct' name=ID '{' members+=StructMember* '}' ';'
;

StructMember returns StructMember:
    VariableDeclaration ';' |
    FunctionDeclaration
;

hidden terminal EJSCRIPT_START: /%EJSCRIPT_START%(.*?)<%/;
hidden terminal EJSCRIPT_END: /%>(.*?)%EJSCRIPT_END%/;
