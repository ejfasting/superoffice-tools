import { URI } from "langium";

export const BUILTIN_EXCEPTIONS_URI = URI.parse("builtins:///exceptions.crmscript-definition");

// The variables a catch block declares implicitly. They are written by hand because the CRMScript
// reference lists them only in prose.
export const BUILTIN_EXCEPTIONS = `exceptions {
  String error;
  String errorLocation;
}
`;
