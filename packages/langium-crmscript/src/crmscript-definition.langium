grammar CrmscriptDefinition

import "crmscript-terminals";

entry DefinitionModel:
    (definitionelements+=DefinitionElement)*;

DefinitionElement:
    Class |
    Enum |
    Globals ';'
;

Class:
    'class' name=ID '{'
    constructors+=Constructor*
    members+=ClassMember*
'}';

Constructor:
    'constructor' '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')' ';';

ClassMember:
    MethodMember | FieldMember;

MethodMember:
    returnType=[Class:ID] (array?='[]' (arrayOfArray?='[]')?)? name=ID '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')' ';'
;

Parameter:
    type=[Class:ID] (array?='[]' (arrayOfArray?='[]')?)? name=ID
;

FieldMember:
    type=[Class:ID] name=ID ';'
;

Enum:
    'enum' name=ID '{' (enumMembers+=EnumMember (',' enumMembers+=EnumMember)*)? '}'
;

EnumMember:
    name=ID '=' value=NUMBER
;

Globals:
    returnType=[Class:ID] (array?='[]' (arrayOfArray?='[]')?)? name=ID '(' (parameters+=Parameter (',' parameters+=Parameter)*)? ')'
;
