grammar CrmscriptImplementation

import "crmscript-definition";

entry ImplementationModel:
    (
        includes+=Include
        | statements+=Statement
        | types+=Type
    )*;

Include:
    '#include'  file=STRING ';';

Statement:
    ExpressionBlock |
    IfStatement |
    WhileStatement |
    ForStatement |
    PrintStatement ';' |
    ReturnStatement ';' |
    Expression ';'
;

Type:
    VariableDeclaration ';' |
    FunctionDeclaration
;

IfStatement:
    'if' '(' condition=Expression ')' block=ExpressionBlock
    ('else' elseBlock=ExpressionBlock)?
;

WhileStatement:
    'while' '(' condition=Expression ')' block=ExpressionBlock
;

ForStatement:
    'for' '(' counter=VariableDeclaration? ';' condition=Expression? ';' execution=Expression? ')' block=ExpressionBlock
;

PrintStatement:
    'print' '(' value=StringExpression ')'
;

ReturnStatement:
    'return' value=Expression?
;

ExpressionBlock:
    '{'
    (statements+=Statement | types+=Type)*
'}'
;

VariableDeclaration returns NamedElement:
    {infer VariableDeclaration} type=[Class:ID] (array?='[]')? (arrayOfArray?='[]')? name=ID (assignment?='=' value=(ConstructorCall | Expression))?
;

ConstructorCall:
    type=[Class:ID] '(' (params+=Parameter (',' params+=Parameter)*)? ')';

Expression:
    Assignment
;

Assignment infers Expression:
    Or ({infer BinaryExpression.left=current} operator=('=' | '+=' | '-=') right=Assignment)?
;

Or infers Expression:
    And ({infer BinaryExpression.left=current} operator='||' right=And)*
;

And infers Expression:
    Comparison ({infer BinaryExpression.left=current} operator='&&' right=Comparison)*
;

Comparison infers Expression:
    Addition ({infer BinaryExpression.left=current} operator=('<' | '<=' | '>' | '>=' | '==' | '!=') right=Addition)*
;

Addition infers Expression:
    Multiplication ({infer BinaryExpression.left=current} operator=('+' | '-') right=Multiplication)*
;

Multiplication infers Expression:
    Unary ({infer BinaryExpression.left=current} operator=('*' | '/' | '%') right=Unary)*
;

Unary infers Expression:
    {infer UnaryExpression} operator=('!' | '-' | '+') value=Unary
    | Postfix
;

Postfix infers Expression:
    MemberCall ({infer PostfixExpression.value=current} operator=('++' | '--'))?
;

MemberCall infers Expression:
    Primary
	(
    // Member call with function call
        ({infer MemberCall.previous=current} "." element=[NamedElement:ID] (
		explicitOperationCall?='('
		(
		    arguments+=Expression (',' arguments+=Expression)*
		)?
		')')?)
    // Chained function call
        | ({infer MemberCall.previous=current}
		explicitOperationCall?='('
		(
		    arguments+=Expression (',' arguments+=Expression)*
		)?
		')')
    // Array element
        | ({infer IndexExpression.receiver=current} '[' index=Expression ']')
    )*;

Primary infers Expression:
    '(' Expression ')' |
    StringExpression |
    BooleanExpression |
    NumberExpression |
    NilExpression |
    FeatureCall
;

FeatureCall infers Expression:
    {infer MemberCall}
	(element=[NamedElement:ID] | element=[NamedElement:'this'])
    // Optional function call after referencing an element
    (explicitOperationCall?='('
	(
	    arguments+=Expression (',' arguments+=Expression)*
	)?
	')')?
;

NumberExpression:
    value=NUMBER;
StringExpression:
    value=STRING;
BooleanExpression:
    value?='true' | 'false';
NilExpression:
    value='nil';


FunctionDeclaration:
    returnType=[Class:ID] (array?='[]')? (arrayOfArray?='[]')? name=ID '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')' body=ExpressionBlock
;

type NamedElement = VariableDeclaration | FunctionDeclaration | Class | MethodMember | FieldMember | Enum | EnumMember | Globals;

hidden terminal WS: /\s+/;
terminal ID: /[_a-zA-Z][\w_]*/;
terminal NUMBER returns string: /[0-9]+(\.[0-9]+|L)?/;
terminal STRING: /"(\\.|[^"\\])*"|'(\\.|[^'\\])*'/;

hidden terminal EJSCRIPT_START: /%EJSCRIPT_START%(.*?)<%/;
hidden terminal EJSCRIPT_END: /%>(.*?)%EJSCRIPT_END%/;
hidden terminal ML_COMMENT: /\/\*[\s\S]*?\*\//;
hidden terminal SL_COMMENT: /\/\/[^\n\r]*/;
