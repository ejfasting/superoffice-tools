import "crmscript-terminals";
import "crmscript-types";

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
    ThisExpression |
    FeatureCall
;

FeatureCall returns Expression:
    {MemberCall}
	element=[NamedElement:ID]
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
// The struct whose method holds it. It is a value, not a name, so rename and references leave it alone.
ThisExpression returns ThisExpression:
    {ThisExpression} 'this';
