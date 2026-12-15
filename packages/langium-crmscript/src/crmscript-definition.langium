grammar CrmscriptDefinition

import "crmscript-terminals";
import "crmscript-types";

entry DefinitionModel returns DefinitionModel:
    (definitionelements+=DefinitionElement)*;

DefinitionElement returns DefinitionElement:
    Class |
    Enum |
    Globals ';' |
    BuiltinExceptions
;

Class returns Class:
    'class' name=ID '{'
    constructors+=Constructor*
    members+=ClassMember*
'}';

Constructor returns Constructor:
    'constructor' '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')' ';';

ClassMember returns ClassMember:
    MethodMember | FieldMember;

MethodMember returns MethodMember:
    returnType=[Class:ID] (array?='[]' (arrayOfArray?='[]')?)? name=ID '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')' ';'
;

Parameter returns Parameter:
    type=[TypeDeclaration:ID] (array?='[]' (arrayOfArray?='[]')?)? name=ID
;

FieldMember returns FieldMember:
    type=[Class:ID] name=ID ';'
;

Enum returns Enum:
    'enum' name=ID '{' (enumMembers+=EnumMember (',' enumMembers+=EnumMember)*)? '}'
;

EnumMember returns EnumMember:
    name=ID '=' value=NUMBER
;

Globals returns Globals:
    returnType=[Class:ID] (array?='[]' (arrayOfArray?='[]')?)? name=ID '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')'
;

BuiltinExceptions returns BuiltinExceptions:
    'exceptions' '{' variables+=ExceptionVariable* '}'
;

ExceptionVariable returns ExceptionVariable:
    type=[Class:ID] name=ID ';'
;
