import { describe, test, expect } from "@jest/globals";
import { parse, JSSyntaxError } from "../../src/parser/parse_to_ast.js";
import {
  VarDeclaration, FunctionDeclaration, IfStatement, ExpressionStatement,
  ReturnStatement,
} from "../../src/ast/statements.js";
import {
  BinaryExpr, CallExpr, NumberLiteral, StringLiteral,
  Identifier, ArrowFunction, ArrayLiteral, ObjectLiteral,
  BooleanLiteral, UnaryExpr, TernaryExpr, MemberExpr,
} from "../../src/ast/expressions.js";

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

describe("ParseSyntaxError", () => {
  test("syntax error raises", () => {
    expect(() => parse("let + ;")).toThrow(JSSyntaxError);
  });
});
