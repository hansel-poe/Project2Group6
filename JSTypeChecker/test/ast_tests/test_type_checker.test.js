/**
 * Unit tests for the TypeChecker visitor.
 *
 * TODO: Implement tests once TypeChecker is implemented.
 */
import { describe, test, expect } from "@jest/globals";
import { parse } from "../../src/parser/parse_to_ast.js";
import { TypeChecker } from "../../src/ast/type_checker.js";

function runTypeChecker(code) {
  const program = parse(code);
  const checker = new TypeChecker();
  return checker.check(program);
}

describe("BinaryExprTypeChecking", () => {
  test("number + number is ok", () => {
    const result = runTypeChecker("let x = 5 + 3;");
    expect(result.errors).toHaveLength(0);
  });

  test("number + string gives warning", () => {
    const result = runTypeChecker("let x = 5 + 'hi';");
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  test("number - string is error", () => {
    const result = runTypeChecker("let x = 5 - 'hi';");
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe("VarDeclaration", () => {
  test("infer number type", () => {
    const result = runTypeChecker("let x = 5;");
    expect(result.errors).toHaveLength(0);
  });

  test("uninitialized variable is undefined", () => {
    const result = runTypeChecker("let x;");
    expect(result.errors).toHaveLength(0);
  });

  test("const without init should error", () => {
    const result = runTypeChecker("const x;");
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe("FunctionTypeChecking", () => {
  test.todo("implement once TypeChecker is complete");
});

describe("Assignment & Lookup", () => {
  test("assign updates type", () => {
    const result = runTypeChecker(`
      let x = 5;
      x = 10;
    `);
    expect(result.errors).toHaveLength(0);
  });

  test("assign to undefined variable errors", () => {
    const result = runTypeChecker(`
      x = 5;
    `);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe("Scoping", () => {
  test("block scope variable not visible outside", () => {
    const result = runTypeChecker(`
      if (true) {
        let x = 5;
      }
      x = 10;
    `);

    expect(result.errors.length).toBeGreaterThan(0);
  });

  test("outer variable accessible inside block", () => {
    const result = runTypeChecker(`
      let x = 5;
      if (true) {
        x = 10;
      }
    `);

    expect(result.errors).toHaveLength(0);
  });
});
