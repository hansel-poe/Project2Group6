/**
 * Unit tests for the TypeChecker visitor.
 *
 * TODO: Implement tests once TypeChecker is implemented.
 */
import { describe, test, expect } from "@jest/globals";
import { parse, JSSyntaxError } from "../../src/parser/parse_to_ast.js";
import { TypeChecker } from "../../src/ast/type_checker.js";
import {
  mergeTypes,
  NUMBER,
  STRING,
  BOOLEAN,
  ANY,
} from "../../src/ast/program.js";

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

  test("number + string is type mismatch error at global scope", () => {
    const result = runTypeChecker("let x = 5 + 'hi';");
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toMatch(/Type mismatch/);
  });

  test("number + string is warning inside function", () => {
    const result = runTypeChecker(`
      function f() { return 5 + 'hi'; }
    `);
    expect(result.errors).toHaveLength(0);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings[0]).toMatch(/Type mismatch/);
  });

  test("number - string is type mismatch error", () => {
    const result = runTypeChecker("let x = 5 - 'hi';");
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toMatch(/Type mismatch/);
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

  test("const without init is a syntax error", () => {
    expect(() => runTypeChecker("const x;")).toThrow(JSSyntaxError);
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

  test("assign to undeclared variable creates implicit global", () => {
    const result = runTypeChecker(`
      x = 5;
    `);
    expect(result.errors).toHaveLength(0);
  });
});

describe("Scoping", () => {
  test("block scope variable not visible outside", () => {
    const result = runTypeChecker(`
      if (true) {
        let x = 5;
      }
      let y = x;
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

describe("mergeTypes", () => {
  test("same types return that type", () => {
    expect(mergeTypes(NUMBER, NUMBER)).toBe(NUMBER);
  });

  test("different types return union", () => {
    const result = mergeTypes(NUMBER, STRING);
    expect(result.kind).toBe("union");
    expect(result.unionTypes).toHaveLength(2);
    const kinds = result.unionTypes.map((t) => t.kind);
    expect(kinds).toContain("number");
    expect(kinds).toContain("string");
  });

  test("any absorbs other types", () => {
    expect(mergeTypes(NUMBER, ANY)).toBe(ANY);
    expect(mergeTypes(ANY, STRING)).toBe(ANY);
  });

  test("merging union with new type extends union", () => {
    const union = mergeTypes(NUMBER, STRING);
    const result = mergeTypes(union, BOOLEAN);
    expect(result.kind).toBe("union");
    expect(result.unionTypes).toHaveLength(3);
    const kinds = result.unionTypes.map((t) => t.kind);
    expect(kinds).toContain("number");
    expect(kinds).toContain("string");
    expect(kinds).toContain("boolean");
  });

  test("merging union with existing type deduplicates", () => {
    const union = mergeTypes(NUMBER, STRING);
    const result = mergeTypes(union, NUMBER);
    expect(result.kind).toBe("union");
    expect(result.unionTypes).toHaveLength(2);
  });

  test("merging two different unions combines all types", () => {
    const union1 = mergeTypes(NUMBER, STRING);
    const union2 = mergeTypes(NUMBER, BOOLEAN);
    const result = mergeTypes(union1, union2);
    expect(result.kind).toBe("union");
    expect(result.unionTypes).toHaveLength(3);
    const kinds = result.unionTypes.map((t) => t.kind);
    expect(kinds).toContain("number");
    expect(kinds).toContain("string");
    expect(kinds).toContain("boolean");
  });
});

describe("Destructuring", () => {
  test("object destructuring infers property types from known object", () => {
    const result = runTypeChecker(`
      let obj = { x: 5, y: "hello" };
      const { x, y } = obj;
      let z = x + 1;
    `);
    // x should be inferred as number (from obj.x), so x + 1 is ok
    expect(result.errors).toHaveLength(0);
  });

  test("object destructuring type mismatch detected", () => {
    const result = runTypeChecker(`
      let obj = { x: 5, y: "hello" };
      const { x, y } = obj;
      let z = y - 1;
    `);
    // y is string (from obj.y), so y - 1 is a type mismatch
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toMatch(/Type mismatch/);
  });

  test("array destructuring creates undefined-typed vars", () => {
    const result = runTypeChecker(`
      const [a, b] = [1, 2];
    `);
    expect(result.errors).toHaveLength(0);
  });
});

describe("UnionTypes", () => {
  test("if/else assigns different types produces union", () => {
    const result = runTypeChecker(`
      let x = 5;
      if (true) {
        x = "hello";
      } else {
        x = 42;
      }
    `);
    expect(result.errors).toHaveLength(0);
  });

  test("union type displayed in error message", () => {
    const result = runTypeChecker(`
      let x = 5;
      if (true) {
        x = "hello";
      } else {
        x = 42;
      }
      let y = x - 1;
    `);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toMatch(/string \| number/);
  });

  test("if without else merges original and then-branch types", () => {
    const result = runTypeChecker(`
      let x = 5;
      if (true) {
        x = "hello";
      }
      let y = x - 1;
    `);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toMatch(/string \| number/);
  });

  test("ternary with different types produces union", () => {
    const result = runTypeChecker(`
      let x = true ? 1 : "two";
    `);
    expect(result.errors).toHaveLength(0);
  });

  test("ternary union used in arithmetic produces error with union type", () => {
    const result = runTypeChecker(`
      let x = true ? 1 : "two";
      let y = x * 2;
    `);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toMatch(/number \| string/);
  });

  test("while loop merges pre-loop and post-loop types", () => {
    const result = runTypeChecker(`
      let x = 5;
      while (true) {
        x = "done";
      }
      let y = x - 1;
    `);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toMatch(/number \| string/);
  });

  test("same type in both branches does not produce union", () => {
    const result = runTypeChecker(`
      let x = 5;
      if (true) {
        x = 10;
      } else {
        x = 20;
      }
      let y = x - 1;
    `);
    expect(result.errors).toHaveLength(0);
  });

  test("union + number is type mismatch at global scope", () => {
    const result = runTypeChecker(`
      let x = 5;
      if (true) {
        x = "hello";
      }
      let y = x + 1;
    `);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toMatch(/Type mismatch/);
  });

  test("nested ifs merge unions correctly", () => {
    const result = runTypeChecker(`
      let x = 5;
      if (true) {
        if (true) {
          x = "hello";
        }
      } else {
        if (true) {
          x = true;
        }
      }
      let y = x - 1;
    `);
    expect(result.errors.length).toBeGreaterThan(0);
    const msg = result.errors[0].message;
    expect(msg).toMatch(/Type mismatch/);
    expect(msg).toMatch(/string/);
    expect(msg).toMatch(/boolean/);
  });
});
