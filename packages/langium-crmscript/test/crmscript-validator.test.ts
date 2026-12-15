import { beforeAll, describe, expect, it } from "vite-plus/test";
import type { LangiumSharedServices } from "langium/lsp";
import { createMemoryWorkspace, parseInWorkspace } from "./helpers/memory-workspace.js";

describe("CrmscriptValidator", () => {
  let shared: LangiumSharedServices;

  beforeAll(async () => {
    ({ shared } = await createMemoryWorkspace());
  });

  async function errors(source: string): Promise<string[]> {
    const document = await parseInWorkspace(shared, source, { validation: true });
    return (document.diagnostics ?? [])
      .filter((diagnostic) => diagnostic.severity === 1)
      .map((diagnostic) =>
        typeof diagnostic.message === "string" ? diagnostic.message : diagnostic.message.value,
      );
  }

  async function warnings(source: string): Promise<string[]> {
    const document = await parseInWorkspace(shared, source, { validation: true });
    return (document.diagnostics ?? [])
      .filter((diagnostic) => diagnostic.severity === 2)
      .map((diagnostic) =>
        typeof diagnostic.message === "string" ? diagnostic.message : diagnostic.message.value,
      );
  }

  it("warns about a break or continue outside a loop", async () => {
    expect(await warnings("break; continue;")).toEqual([
      "A 'break' outside a loop does nothing.",
      "A 'continue' outside a loop does nothing.",
    ]);
  });

  it("warns about a break in a function that is declared inside a loop", async () => {
    expect(await warnings("while (true) { Void f() { break; } }")).toEqual([
      "A 'break' outside a loop does nothing.",
    ]);
  });

  it("accepts a break or continue inside a while or a for loop, however deep", async () => {
    const source = "while (true) { if (true) { break; } } for (;;) { if (true) continue; }";
    expect(await warnings(source)).toEqual([]);
  });

  it("accepts a break inside a foreach loop", async () => {
    expect(await warnings("String[] a; foreach (String s in a) { break; }")).toEqual([]);
  });

  it("reports assigning a value of a different basic type", async () => {
    expect(await errors('Integer i; i = "x";')).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("reports assigning an Integer to a Float", async () => {
    expect(await errors("Float f; f = 2;")).toEqual([
      "A value of type 'Integer' cannot be used where a value of type 'Float' is expected.",
    ]);
  });

  it("reports assigning a parameter to a variable of a different type", async () => {
    expect(await errors("Integer f(String a) { Integer b; b = a; return b; }")).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("accepts assigning a whole-valued decimal literal to a Float", async () => {
    expect(await errors("Float f; f = 2.0;")).toEqual([]);
  });

  it("accepts assigning a negated Long literal to a Long", async () => {
    expect(await errors("Long n; n = -5L;")).toEqual([]);
  });

  it("accepts assigning a value of the same type", async () => {
    expect(await errors('String s; s = "a"; Float f; f = 2.5;')).toEqual([]);
  });

  it("accepts assigning nil to a class", async () => {
    expect(await errors("Company c; c = nil;")).toEqual([]);
  });

  it("accepts assigning an array method result to an array of the same class", async () => {
    expect(await errors('String s; String[] parts; parts = s.split(",");')).toEqual([]);
  });

  it("accepts assigning a global function's result to a variable of its return type", async () => {
    expect(await errors("DateTime d; d = getCurrentDateTime();")).toEqual([]);
  });

  it("accepts assigning an array element to a variable of the element's class", async () => {
    expect(await errors("String[] p; String x; x = p[0];")).toEqual([]);
  });

  it("reports assigning a two-dimensional array to a one-dimensional one", async () => {
    expect(await errors("String[][] grid; String[] row; row = grid;")).toEqual([
      "A value of type 'String[][]' cannot be used where a value of type 'String[]' is expected.",
    ]);
  });

  it("accepts assigning any value to a Generic", async () => {
    expect(await errors('Generic g; g = 5; g = "6";')).toEqual([]);
  });

  it("reports an initial value of a different basic type", async () => {
    expect(await errors('Integer i = "x";')).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("reports an Integer as the initial value of a Long", async () => {
    expect(await errors("Long l = 5;")).toEqual([
      "A value of type 'Integer' cannot be used where a value of type 'Long' is expected.",
    ]);
  });

  it("reports a single value as the initial value of an array", async () => {
    expect(await errors('String[] a = "x";')).toEqual([
      "A value of type 'String' cannot be used where a value of type 'String[]' is expected.",
    ]);
  });

  it("reports a constructed value of another class as an initial value", async () => {
    expect(await errors('String s = Integer("5");')).toEqual([
      "A value of type 'Integer' cannot be used where a value of type 'String' is expected.",
    ]);
  });

  it("reports a wrong initial value of a declaration in an unbraced branch", async () => {
    expect(await errors('if (true) Integer i = "x";')).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("reports a wrong initial value of a for loop counter", async () => {
    expect(await errors('for (Integer k = "x"; k < 3; k++) {}')).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("reports a function named without a call as an initial value", async () => {
    expect(await errors("Integer f() { return 1; } Integer i = f;")).toEqual([
      "A value of type '() => Integer' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("accepts an initial value of the declared type", async () => {
    expect(await errors("Integer i = 5;")).toEqual([]);
  });

  it("accepts nil as the initial value of a class", async () => {
    expect(await errors("Company c = nil;")).toEqual([]);
  });

  it("accepts any initial value for a Generic", async () => {
    expect(await errors('Generic g = 5; Generic h = "6";')).toEqual([]);
  });

  it("accepts an array method result as the initial value of an array", async () => {
    expect(await errors('String s; String[] parts = s.split(",");')).toEqual([]);
  });

  it("accepts a call without arguments as an initial value", async () => {
    expect(await errors("DateTime d = getCurrentDateTime();")).toEqual([]);
  });

  it("reports a wrong operation in an initial value once", async () => {
    expect(await errors('Integer i = "a" - 1;')).toEqual([
      "Cannot perform operation '-' on values of type 'String' and 'Integer'.",
    ]);
  });

  it("reports a binary operator applied to operands of different types", async () => {
    expect(await errors("String s; s + 1;")).toEqual([
      "Cannot perform operation '+' on values of type 'String' and 'Integer'.",
    ]);
  });

  it("reports comparing values of different classes", async () => {
    expect(await errors("Company c; Ticket t; c == t;")).toEqual([
      "Cannot perform operation '==' on values of type 'Company' and 'Ticket'.",
    ]);
  });

  it("accepts comparing the results of two parenthesised comparisons", async () => {
    expect(await errors("Integer a = 1; Integer b = 2; Bool x = (a < b) == (b < a);")).toEqual([]);
  });

  it("reports a wrong operation once, not again in the assignment", async () => {
    expect(await errors('Integer i; i = "a" - 1;')).toEqual([
      "Cannot perform operation '-' on values of type 'String' and 'Integer'.",
    ]);
  });

  it("reports a wrong operand once, not again in the enclosing operation", async () => {
    expect(await errors('String s; s = 1 + ("a" - 1);')).toEqual([
      "Cannot perform operation '-' on values of type 'String' and 'Integer'.",
    ]);
  });

  it("reports a unary operator applied to a value of the wrong type", async () => {
    expect(await errors("Integer i; Bool b; b = !i;")).toEqual([
      "Cannot perform operation '!' on value of type 'Integer'.",
    ]);
  });

  it("reports a postfix operator applied to a value of the wrong type", async () => {
    expect(await errors("String s; s++;")).toEqual([
      "Cannot perform operation '++' on value of type 'String'.",
    ]);
  });

  it("accepts arithmetic on Bytes assigned to a Byte", async () => {
    expect(await errors("Byte a; Byte b; b = a + b;")).toEqual([]);
  });

  it("reports indexing a value that is not an array", async () => {
    expect(await errors("Integer q; Integer x; x = q[0];")).toEqual([
      "Cannot index a value of type 'Integer'.",
    ]);
  });

  it("reports an array index that is not an Integer", async () => {
    expect(await errors('String[] p; String x; x = p["a"];')).toEqual([
      "An array index must be of type 'Integer', not 'String'.",
    ]);
  });

  it("accepts a struct as a variable, parameter and return type", async () => {
    expect(
      await errors("struct Car { String brand; }; Car c; Car f(Car p) { return p; } c = f(c);"),
    ).toEqual([]);
  });

  it("reports nil assigned to a struct", async () => {
    expect(await errors("struct Car { String brand; }; Car c = nil;")).toEqual([
      "A value of type 'nil' cannot be used where a value of type 'Car' is expected.",
    ]);
  });

  it("reports a struct assigned to a variable of another type", async () => {
    expect(await errors("struct Car { String brand; }; Car c; Integer i = c;")).toEqual([
      "A value of type 'Car' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("reads a field of a struct variable after a dot", async () => {
    const source = "struct Car { String brand; }; Car c; String b = c.brand; Integer i = c.brand;";
    expect(await errors(source)).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("accepts a struct in a Generic", async () => {
    expect(await errors("struct Car { String brand; }; Car c; Generic g = c;")).toEqual([]);
  });

  it("accepts indexing and looping over an array of structs", async () => {
    expect(
      await errors(
        "struct Car { String brand; }; Car[] cars; Car c = cars[0]; foreach (Car x in cars) { }",
      ),
    ).toEqual([]);
  });

  it("reports an arithmetic operator on structs", async () => {
    expect(await errors("struct Car { String brand; }; Car a; Car b; a + b;")).toEqual([
      "Cannot perform operation '+' on values of type 'Car' and 'Car'.",
    ]);
  });

  it("reports a comparison of two structs of the same type", async () => {
    expect(await errors("struct Home { }; Home h; Home g; Bool b = h == g;")).toEqual([
      "Cannot perform operation '==' on values of type 'Home' and 'Home'.",
    ]);
  });

  it("reports a comparison of a struct with nil", async () => {
    expect(await errors("struct Home { }; Home h; Bool b = h != nil;")).toEqual([
      "Cannot perform operation '!=' on values of type 'Home' and 'nil'.",
    ]);
  });

  it("reports a call to a struct", async () => {
    expect(await errors("struct Car { }; Car();")).toEqual([
      "Could not resolve reference to NamedElement named 'Car'.",
    ]);
  });

  it("accepts a function with the name of a struct that it returns", async () => {
    const source =
      'struct Car { String brand; }; Car Car(String b) { Car c; return c; } Car d = Car("Volvo");';
    expect(await errors(source)).toEqual([]);
  });

  it("reports a variable declared twice at the top level", async () => {
    expect(await errors("Integer a; String a;")).toEqual([
      "The name 'a' is already declared in this scope.",
    ]);
  });

  it("reports a variable declared twice in one block", async () => {
    expect(await errors("if (true) { Integer a; Integer a; }")).toEqual([
      "The name 'a' is already declared in this scope.",
    ]);
  });

  it("reports a variable with the name of a parameter of its function", async () => {
    expect(await errors("Integer f(Integer a) { Integer a; return a; }")).toEqual([
      "The name 'a' is already declared in this scope.",
    ]);
  });

  it("reports two parameters with the same name", async () => {
    expect(await errors("Integer f(Integer a, String a) { return 1; }")).toEqual([
      "The name 'a' is already declared in this scope.",
    ]);
  });

  it("accepts a name declared again in a nested block", async () => {
    expect(await errors("Integer a; if (true) { Integer a; }")).toEqual([]);
  });

  it("accepts the same counter name in two for loops", async () => {
    expect(
      await errors("for (Integer i = 0; i < 2; i++) { } for (Integer i = 0; i < 2; i++) { }"),
    ).toEqual([]);
  });

  it("reports an if condition that is not a Bool", async () => {
    expect(await errors("if (1) { }")).toEqual([
      "A condition must be of type 'Bool', not 'Integer'.",
    ]);
  });

  it("reports a while condition that is not a Bool", async () => {
    expect(await errors('while ("x") { }')).toEqual([
      "A condition must be of type 'Bool', not 'String'.",
    ]);
  });

  it("accepts an Integer counter, declared or assigned", async () => {
    expect(
      await errors("Integer i; for (i = 0; i < 3; i++) { } for (Integer k = 0; k < 3; k++) { }"),
    ).toEqual([]);
  });

  it("reports a declared for loop counter that is not an Integer", async () => {
    expect(await errors("for (Long l = 0L; l < 3L; l++) { }")).toEqual([
      "A for loop counter must be of type 'Integer', not 'Long'.",
    ]);
  });

  it("reports an assigned for loop counter that is not an Integer", async () => {
    expect(await errors('String s; for (s = "a"; ; ) { }')).toEqual([
      "A for loop counter must be of type 'Integer', not 'String'.",
    ]);
  });

  it("reports a wrong value in the start of a for loop only once", async () => {
    expect(await errors('Integer i; for (i = "x"; ; ) { }')).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("reports a for loop start that is not a declaration or an assignment", async () => {
    const message = "The start of a for loop must be a declaration or an '=' assignment.";
    expect(await errors("Integer i; for (i + 1; ; ) { }")).toEqual([message]);
    expect(await errors("Integer i; for (i += 1; ; ) { }")).toEqual([message]);
  });

  it("reports a for condition that is not a Bool", async () => {
    expect(await errors("for (Integer i = 0; i; i++) { }")).toEqual([
      "A condition must be of type 'Bool', not 'Integer'.",
    ]);
  });

  it("accepts a for loop without a condition", async () => {
    expect(await errors("for (;;) { }")).toEqual([]);
  });

  it("reports an assignment used as a condition", async () => {
    expect(await errors("Integer n; if (n = 1) { }")).toEqual([
      "A condition must be of type 'Bool', not 'Integer'.",
    ]);
  });

  it("reports a condition that is not a Bool in an unbraced if and else if", async () => {
    expect(await errors("Integer n; if (n) n = 1; else if (n) n = 2;")).toEqual([
      "A condition must be of type 'Bool', not 'Integer'.",
      "A condition must be of type 'Bool', not 'Integer'.",
    ]);
  });

  it("accepts Bool conditions", async () => {
    expect(await errors("Bool b; if (b) { } while (b && true) { }")).toEqual([]);
  });

  it("reports only the operator error for an illegal comparison in a condition", async () => {
    expect(await errors('if (1 < "a") { }')).toEqual([
      "Cannot perform operation '<' on values of type 'Integer' and 'String'.",
    ]);
  });

  it("reports only the operator error for illegal arithmetic in a condition", async () => {
    expect(await errors('if (1 + "a") { }')).toEqual([
      "Cannot perform operation '+' on values of type 'Integer' and 'String'.",
    ]);
  });

  it("reports a returned value of a different type than the function's", async () => {
    expect(await errors('Integer f() { return "x"; }')).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("accepts returning a value of the function's type", async () => {
    expect(await errors("Integer f(Integer a) { return a; }")).toEqual([]);
  });

  it("reports a wrong returned value inside a nested block", async () => {
    expect(await errors('Integer f(Bool b) { if (b) { return "x"; } return 1; }')).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("reports a wrong returned value in an unbraced branch", async () => {
    expect(await errors('Integer f(Bool b) { if (b) return 1; else return "x"; }')).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("reports a value returned from a Void function", async () => {
    expect(await errors("Void f() { return 1; }")).toEqual([
      "A Void function cannot return a value.",
    ]);
  });

  it("reports a return without a value in a function that is not Void", async () => {
    expect(await errors("Integer f() { return; }")).toEqual([
      "A function of type 'Integer' must return a value.",
    ]);
  });

  it("accepts a return without a value in a Void function", async () => {
    expect(await errors("Void f() { return; }")).toEqual([]);
  });

  it("accepts returning any value from a Generic function", async () => {
    expect(await errors("Generic f() { return 1; }")).toEqual([]);
  });

  it("accepts returning an array from a function of the same array type", async () => {
    expect(await errors("String[] f() { String[] s; return s; }")).toEqual([]);
  });

  it("reports returning a single value from an array function", async () => {
    expect(await errors("String[] f() { String s; return s; }")).toEqual([
      "A value of type 'String' cannot be used where a value of type 'String[]' is expected.",
    ]);
  });

  it("accepts a return without a value outside any function", async () => {
    expect(await errors("return;")).toEqual([]);
  });

  it("accepts a script that uses built-in enum members as Integer values", async () => {
    const source = `
#setLanguageLevel 4;

NSSaleAgent saleAgent;
NSSaleEntity sale = saleAgent.GetSaleEntity(123);

Integer status = sale.GetStatus();

if (status == NSSaleStatus.Open)
  printLine("Sale is open");
else if (status == NSSaleStatus.Sold)
  printLine("Sale is sold");

sale.SetStatus(NSSaleStatus.Lost);
saleAgent.SaveSaleEntity(sale);

Integer addressType = NSAddressType.ContactPostalAddress;
printLine("Postal address type = " + addressType.toString());
`;
    expect(await errors(source)).toEqual([]);
  });

  it("reports assigning a built-in enum member to a String", async () => {
    expect(await errors("String s = NSActivityStatus.Completed;")).toEqual([
      "A value of type 'Integer' cannot be used where a value of type 'String' is expected.",
    ]);
  });

  it("accepts a global function called with arguments that fit its parameters", async () => {
    expect(await errors('printLine("x");')).toEqual([]);
  });

  it("accepts print with a String variable or a String expression", async () => {
    expect(await errors('String b = "b"; String s = "a"; print(s); print("a" + b);')).toEqual([]);
  });

  it("reports print called with an argument that is not a String", async () => {
    expect(await errors("print(1);")).toEqual([
      "A value of type 'Integer' cannot be used where a value of type 'String' is expected.",
    ]);
  });

  it("accepts print as a variable name", async () => {
    expect(await errors('String print = "x";')).toEqual([]);
  });

  it("reports a global function called with the wrong number of arguments", async () => {
    expect(await errors('printLine("x", "y");')).toEqual(["'printLine' takes 1 argument, not 2."]);
  });

  it("reports an argument whose type does not fit the parameter", async () => {
    expect(await errors("printLine(5);")).toEqual([
      "A value of type 'Integer' cannot be used where a value of type 'String' is expected.",
    ]);
  });

  it("reports a method called with an argument of the wrong type", async () => {
    expect(await errors("String s; s.find(5);")).toEqual([
      "A value of type 'Integer' cannot be used where a value of type 'String' is expected.",
    ]);
  });

  it("accepts any argument for a Generic parameter", async () => {
    expect(await errors('Bool b = GenericToBool(5); b = GenericToBool("x");')).toEqual([]);
  });

  it("reports a Generic argument for a parameter of another class", async () => {
    expect(await errors("Generic g; printLine(g);")).toEqual([
      "A value of type 'Generic' cannot be used where a value of type 'String' is expected.",
    ]);
  });

  it("accepts nil as an argument for a class parameter", async () => {
    expect(await errors("printLine(nil);")).toEqual([]);
  });

  it("accepts a call that fits one overload by its number of arguments", async () => {
    expect(
      await errors('Integer i; String s = i.toHex(); s = i.toHex(2); s = makePassword(8, "ab");'),
    ).toEqual([]);
  });

  it("accepts a call that fits one overload by the types of its arguments", async () => {
    expect(await errors('assertEquals(1.5, 2.5); assertEquals("a", "b");')).toEqual([]);
  });

  it("checks a call only against the overloads declared before it", async () => {
    const source =
      'Integer f(Integer a) { return a; } f("x"); Integer f(String s) { return 1; } f("x");';
    expect(await errors(source)).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
    ]);
  });

  it("reports a call that fits no overload once", async () => {
    expect(await errors('Integer i; String s = i.toHex("x");')).toEqual([
      "No overload of 'toHex' takes arguments of type (String).",
    ]);
  });

  it("reports a call without arguments that fits no overload", async () => {
    expect(await errors("String s = makePassword();")).toEqual([
      "No overload of 'makePassword' takes no arguments.",
    ]);
  });

  it("reports a call with a number of arguments that no overload takes by that number", async () => {
    expect(await errors("assertEquals(1, 2, 3);")).toEqual([
      "No overload of 'assertEquals' takes 3 arguments.",
    ]);
  });

  it("names an argument of unknown type as unknown when no overload fits", async () => {
    expect(await errors('addHtmlElement(noSuchName, 5, 1, "c");')).toEqual([
      "Could not resolve reference to NamedElement named 'noSuchName'.",
      "No overload of 'addHtmlElement' takes arguments of type (unknown, Integer, Integer, String).",
    ]);
  });

  it("reports too few arguments for a function with several parameters", async () => {
    expect(
      await errors("Integer add(Integer a, Integer b) { return a + b; } Integer x = add(1);"),
    ).toEqual(["'add' takes 2 arguments, not 1."]);
  });

  it("accepts a constructor call that fits one of the class's constructors", async () => {
    expect(
      await errors('Integer a = Integer("5"); Integer b = Integer(5); Integer c = Integer();'),
    ).toEqual([]);
  });

  it("reports a constructor call that fits none of the class's constructors", async () => {
    expect(await errors("Integer i = Integer(true);")).toEqual([
      "No constructor of 'Integer' takes arguments of type (Bool).",
    ]);
  });

  it("reports a call to a class's only constructor with the wrong number of arguments", async () => {
    expect(await errors("Generic g = Generic(5);")).toEqual([
      "The constructor of 'Generic' takes no arguments, not 1.",
    ]);
  });

  it("does not check a call to a class the library has no constructors for", async () => {
    expect(await errors("LocalizedField f = LocalizedField(5);")).toEqual([]);
  });

  it("reports a wrong operation in an argument once, not again as a wrong argument", async () => {
    expect(await errors('printLine(1 + "a");')).toEqual([
      "Cannot perform operation '+' on values of type 'Integer' and 'String'.",
    ]);
  });

  it("reports an unresolved name in an argument once", async () => {
    expect(await errors("printLine(noSuchName);")).toEqual([
      "Could not resolve reference to NamedElement named 'noSuchName'.",
    ]);
  });

  it("checks the arguments of a call to a script's own function", async () => {
    const source =
      'Integer twice(Integer n) { return n + n; } Integer a = twice(2); a = twice("2"); a = twice();';
    expect(await errors(source)).toEqual([
      "A value of type 'String' cannot be used where a value of type 'Integer' is expected.",
      "'twice' takes 1 argument, not 0.",
    ]);
  });

  it("reports a throw of a value that is not a String", async () => {
    expect(await errors("throw 1;")).toEqual([
      "A throw needs a String, not a value of type 'Integer'.",
    ]);
  });

  it("does not report a throw of an unknown name again", async () => {
    expect(await errors("throw nothing;")).toEqual([
      "Could not resolve reference to NamedElement named 'nothing'.",
    ]);
  });
});
