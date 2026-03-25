import { describe, test, expect } from "@jest/globals";
import { parse, JSSyntaxError } from "../../src/parser/parse_to_ast.js";
import {
  VarDeclaration,
  FunctionDeclaration,
  ClassDeclaration,
  IfStatement,
  ExpressionStatement,
  ReturnStatement,
} from "../../src/ast/statements.js";
import {
  BinaryExpr,
  CallExpr,
  NumberLiteral,
  StringLiteral,
  Identifier,
  ArrowFunction,
  ArrayLiteral,
  ObjectLiteral,
  BooleanLiteral,
  UnaryExpr,
  TernaryExpr,
  MemberExpr,
  NewExpr,
} from "../../src/ast/expressions.js";
import {
  TryStatement,
  Assignment,
  WhileStatement,
  ExpressionStatement as ExprStmt,
} from "../../src/ast/statements.js";

describe("ParseVarDeclaration", () => {
  test("parse let number", () => {
    const program = parse("let x = 42;");
    expect(program.statements).toHaveLength(1);
    const stmt = program.statements[0];
    expect(stmt).toBeInstanceOf(VarDeclaration);
    expect(stmt.kind).toBe("let");
    expect(stmt.name).toBe("x");
    expect(stmt.init).toBeInstanceOf(NumberLiteral);
    expect(stmt.init.value).toBe(42);
  });

  test("parse const string", () => {
    const program = parse('const s = "hi";');
    const stmt = program.statements[0];
    expect(stmt).toBeInstanceOf(VarDeclaration);
    expect(stmt.kind).toBe("const");
    expect(stmt.name).toBe("s");
    expect(stmt.init).toBeInstanceOf(StringLiteral);
    expect(stmt.init.value).toBe("hi");
  });

  test("parse let no init", () => {
    const program = parse("let y;");
    const stmt = program.statements[0];
    expect(stmt).toBeInstanceOf(VarDeclaration);
    expect(stmt.init).toBeNull();
  });
});

describe("ParseExpressions", () => {
  test("parse binary add", () => {
    const program = parse("let r = x + y;");
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(BinaryExpr);
    expect(stmt.init.op).toBe("+");
  });

  test("parse function call", () => {
    const program = parse("f(1, 2);");
    const stmt = program.statements[0];
    expect(stmt).toBeInstanceOf(ExpressionStatement);
    const call = stmt.expression;
    expect(call).toBeInstanceOf(CallExpr);
    expect(call.args).toHaveLength(2);
  });

  test("parse member access", () => {
    const program = parse("let v = obj.prop;");
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(MemberExpr);
    expect(stmt.init.property).toBe("prop");
  });

  test("parse array literal", () => {
    const program = parse("let a = [1, 2, 3];");
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(ArrayLiteral);
    expect(stmt.init.elements).toHaveLength(3);
  });

  test("parse object literal", () => {
    const program = parse('let o = { x: 1, y: "hi" };');
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(ObjectLiteral);
    expect(stmt.init.properties).toHaveLength(2);
    expect(stmt.init.properties[0][0]).toBe("x");
  });

  test("parse unary not", () => {
    const program = parse("let b = !true;");
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(UnaryExpr);
    expect(stmt.init.op).toBe("!");
  });

  test("parse ternary", () => {
    const program = parse("let v = x ? 1 : 2;");
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(TernaryExpr);
  });
});

describe("ParseStatements", () => {
  test("parse if else", () => {
    const program = parse("if (x) { let a = 1; } else { let b = 2; }");
    const stmt = program.statements[0];
    expect(stmt).toBeInstanceOf(IfStatement);
    expect(stmt.thenBlock).toHaveLength(1);
    expect(stmt.elseBlock).not.toBeNull();
    expect(stmt.elseBlock).toHaveLength(1);
  });

  test("parse function decl", () => {
    const program = parse("function foo(a, b) { return a; }");
    const stmt = program.statements[0];
    expect(stmt).toBeInstanceOf(FunctionDeclaration);
    expect(stmt.name).toBe("foo");
    expect(stmt.params).toEqual(["a", "b"]);
    expect(stmt.body).toHaveLength(1);
    expect(stmt.body[0]).toBeInstanceOf(ReturnStatement);
  });

  test("parse arrow function", () => {
    const program = parse("let f = (x) => x + 1;");
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(ArrowFunction);
    expect(stmt.init.params).toEqual(["x"]);
  });
});

describe("ParseNewFeatures", () => {
  test("parse compound assignment +=", () => {
    const program = parse("let x = 5; x += 3;");
    const stmt = program.statements[1];
    expect(stmt).toBeInstanceOf(ExpressionStatement);
    const assign = stmt.expression;
    expect(assign).toBeInstanceOf(Assignment);
    expect(assign.value).toBeInstanceOf(BinaryExpr);
    expect(assign.value.op).toBe("+");
  });

  test("parse update expression i++", () => {
    const program = parse("let i = 0; i++;");
    const stmt = program.statements[1];
    const assign = stmt.expression;
    expect(assign).toBeInstanceOf(Assignment);
    expect(assign.value).toBeInstanceOf(BinaryExpr);
    expect(assign.value.op).toBe("+");
  });

  test("parse new expression", () => {
    const program = parse("let x = new Date();");
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(NewExpr);
  });

  test("parse try/catch", () => {
    const program = parse("try { let x = 1; } catch (e) { let y = 2; }");
    const stmt = program.statements[0];
    expect(stmt).toBeInstanceOf(TryStatement);
    expect(stmt.block).toHaveLength(1);
    expect(stmt.handler.param).toBe("e");
    expect(stmt.handler.body).toHaveLength(1);
  });

  test("parse class declaration", () => {
    const program = parse("class Foo { constructor(x) { this.x = x; } }");
    expect(program.statements[0]).toBeInstanceOf(ClassDeclaration);
    expect(program.statements[0].name).toBe("Foo");
    expect(program.statements[0].constructorParams).toEqual(["x"]);
  });

  test("parse computed member access", () => {
    const program = parse("let v = obj['prop'];");
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(MemberExpr);
    expect(stmt.init.property).toBe("prop");
  });

  test("parse template literal", () => {
    const program = parse("let s = `hello`;");
    expect(program.statements[0].init).toBeInstanceOf(StringLiteral);
  });
});

describe("ParseDestructuring", () => {
  test("parse object destructuring", () => {
    const program = parse("const { a, b } = obj;");
    // Returns array of two VarDeclarations (same pattern as multi-var declarations)
    const decls = program.statements[0];
    expect(Array.isArray(decls)).toBe(true);
    expect(decls).toHaveLength(2);
    expect(decls[0]).toBeInstanceOf(VarDeclaration);
    expect(decls[0].name).toBe("a");
    expect(decls[0].init).toBeInstanceOf(MemberExpr);
    expect(decls[0].init.property).toBe("a");
    expect(decls[1].name).toBe("b");
  });

  test("parse object destructuring with rename", () => {
    const program = parse("const { x: renamed } = obj;");
    const stmt = program.statements[0];
    expect(stmt).toBeInstanceOf(VarDeclaration);
    expect(stmt.name).toBe("renamed");
    expect(stmt.init).toBeInstanceOf(MemberExpr);
    expect(stmt.init.property).toBe("x");
  });

  test("parse array destructuring", () => {
    const program = parse("const [x, y] = arr;");
    const decls = program.statements[0];
    expect(Array.isArray(decls)).toBe(true);
    expect(decls).toHaveLength(2);
    expect(decls[0]).toBeInstanceOf(VarDeclaration);
    expect(decls[0].name).toBe("x");
    expect(decls[1].name).toBe("y");
  });

  test("parse destructuring with defaults", () => {
    const program = parse("const { a = 1 } = obj;");
    const stmt = program.statements[0];
    expect(stmt).toBeInstanceOf(VarDeclaration);
    expect(stmt.name).toBe("a");
  });

  test("parse destructured function params", () => {
    const program = parse("function f({ a, b }) { return a; }");
    const fn = program.statements[0];
    expect(fn).toBeInstanceOf(FunctionDeclaration);
    expect(fn.params).toEqual(["a", "b"]);
  });

  test("parse destructured arrow params", () => {
    const program = parse("let f = ([x, y]) => x;");
    const arrow = program.statements[0].init;
    expect(arrow).toBeInstanceOf(ArrowFunction);
    expect(arrow.params).toEqual(["x", "y"]);
  });
});

describe("ParseDoWhile", () => {
  test("parse do while", () => {
    const program = parse("do { let x = 1; } while (true);");
    const stmt = program.statements[0];
    expect(stmt).toBeInstanceOf(WhileStatement);
    expect(stmt.body).toHaveLength(1);
  });
});

describe("ParseOptionalChaining", () => {
  test("parse optional member access", () => {
    const program = parse("let v = obj?.prop;");
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(MemberExpr);
    expect(stmt.init.property).toBe("prop");
  });

  test("parse optional call", () => {
    const program = parse("let v = fn?.();");
    const stmt = program.statements[0];
    expect(stmt.init).toBeInstanceOf(CallExpr);
  });
});

describe("ParseAwait", () => {
  test("parse await expression", () => {
    const program = parse("async function f() { let x = await promise; }");
    const fn = program.statements[0];
    expect(fn).toBeInstanceOf(FunctionDeclaration);
    expect(fn.body).toHaveLength(1);
  });
});

describe("ParsePassThroughStatements", () => {
  test("parse debugger statement", () => {
    const program = parse("debugger;");
    expect(program.statements).toHaveLength(1);
  });

  test("parse labeled statement", () => {
    const program = parse(
      "outer: for (let i = 0; i < 10; i++) { break outer; }",
    );
    expect(program.statements).toHaveLength(1);
  });
});

describe("ParseSyntaxError", () => {
  test("syntax error raises", () => {
    expect(() => parse("let + ;")).toThrow(JSSyntaxError);
  });
});
