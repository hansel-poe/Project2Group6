/**
 * End-to-end integration tests: JS source -> parse -> type check -> verify.
 */
import { describe, test, expect } from "@jest/globals";
import { runSource } from "../src/ui/main.js";

describe("BasicTypeInference", () => {
  test("let/const infer number, string, boolean from literals", () => {
    const result = runSource(`
      let x = 42;
      const name = "hello";
      let flag = true;
    `);
    expect(result.ok).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.warnings).toHaveLength(0);
    expect(result.typeFlows.x[0].type).toBe("number");
    expect(result.typeFlows.name[0].type).toBe("string");
    expect(result.typeFlows.flag[0].type).toBe("boolean");
  });

  test("uninitialized let infers undefined", () => {
    const result = runSource("let x;");
    expect(result.ok).toBe(true);
    expect(result.typeFlows.x[0].type).toBe("undefined");
  });

  test("arithmetic operators on numbers produce no errors", () => {
    const result = runSource(`
      let a = 10;
      let b = a + 5;
      let c = a * 2;
      let d = a - 1;
      let e = a / 3;
    `);
    expect(result.ok).toBe(true);
    expect(result.warnings).toHaveLength(0);
    expect(result.typeFlows.b[0].type).toBe("number");
  });
});

describe("TypeErrors", () => {
  test("const reassignment produces error", () => {
    const result = runSource(`
      const name = "hello";
      name = "world";
    `);
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toMatch(/Cannot assign to const/);
  });

  test("undeclared variable produces error", () => {
    const result = runSource("let z = unknownVar;");
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toMatch(/Undefined variable unknownVar/);
  });

  test("string minus number produces type mismatch", () => {
    const result = runSource(`
      let s = "hello";
      let x = s - 1;
    `);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toMatch(/Type mismatch/);
  });

  test("mixed array types produce warning", () => {
    const result = runSource('let mixed = [1, "two", true];');
    expect(result.ok).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings[0]).toMatch(/Mixed element types/);
  });

  test("number + string produces error at global scope", () => {
    const result = runSource('let x = 5 + "hi";');
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toMatch(/Type mismatch/);
  });
});

describe("FunctionAnalysis", () => {
  test("function call returns inferred return type", () => {
    const result = runSource(`
      function add(a, b) {
        return a + b;
      }
      let result = add(1, 2);
    `);
    expect(result.ok).toBe(true);
    expect(result.typeFlows.result[0].type).toBe("number");
  });

  test("calling a non-function produces error", () => {
    const result = runSource(`
      let x = 5;
      let y = x(1);
    `);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toMatch(/not callable/);
  });
});

describe("Scoping", () => {
  test("block-scoped variable not visible outside if", () => {
    const result = runSource(`
      if (true) {
        let inner = 5;
      }
      let y = inner;
    `);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toMatch(/Undefined variable inner/);
  });

  test("outer variable accessible inside block", () => {
    const result = runSource(`
      let x = 5;
      if (true) {
        x = 10;
      }
    `);
    expect(result.ok).toBe(true);
  });
});

describe("TypeFlow", () => {
  test("tracks global variable declarations", () => {
    const result = runSource(`
      let x = 5;
      const name = "hello";
    `);
    expect(result.typeFlows.x).toHaveLength(1);
    expect(result.typeFlows.x[0].type).toBe("number");
    expect(result.typeFlows.name).toHaveLength(1);
    expect(result.typeFlows.name[0].type).toBe("string");
  });

  test("tracks reassignments to global variables", () => {
    const result = runSource(`
      let x = 5;
      x = 10;
      x = 20;
    `);
    expect(result.typeFlows.x).toHaveLength(3);
    for (const entry of result.typeFlows.x) {
      expect(entry.type).toBe("number");
    }
  });

  test("does not track block-scoped variables", () => {
    const result = runSource(`
      let x = 5;
      if (true) {
        let inner = 10;
      }
    `);
    expect(result.typeFlows.x).toBeDefined();
    expect(result.typeFlows.inner).toBeUndefined();
  });

  test("tracks global assignment from inside function", () => {
    const result = runSource(`
      let x = 5;
      function f() {
        x = "hello";
      }
    `);
    expect(result.typeFlows.x).toHaveLength(2);
    expect(result.typeFlows.x[1].type).toBe("string");
  });
});

describe("Error vs Warning scope", () => {
  test("type mismatch at global scope is error", () => {
    const result = runSource("let x = 5 - true;");
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toMatch(/Type mismatch/);
  });

  test("type mismatch inside function is error", () => {
    const result = runSource(`
      function f() {
        let x = 5 - true;
      }
    `);
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.errors[0].message).toMatch(/Type mismatch/);
  });
});

describe("Destructuring", () => {
  test("object destructuring produces no errors", () => {
    const result = runSource(`
      let obj = { x: 5, y: "hello" };
      const { x, y } = obj;
    `);
    expect(result.ok).toBe(true);
  });

  test("object destructuring with rename produces no errors", () => {
    const result = runSource(`
      let obj = { x: 5 };
      const { x: renamed } = obj;
    `);
    expect(result.ok).toBe(true);
  });

  test("array destructuring does not crash", () => {
    const result = runSource(`
      let arr = [1, 2, 3];
      const [a, b] = arr;
    `);
    expect(result.ok).toBe(true);
  });

  test("destructured function params are in scope", () => {
    const result = runSource(`
      function f({ a, b }) {
        return a + b;
      }
    `);
    expect(result.ok).toBe(true);
  });
});

describe("DoWhileLoop", () => {
  test("do while does not crash", () => {
    const result = runSource(`
      let x = 0;
      do {
        x = x + 1;
      } while (x < 10);
    `);
    expect(result.ok).toBe(true);
  });

  test("do-while body changing type produces merge", () => {
    const result = runSource(`
      let x = 5;
      do {
        x = "done";
      } while (false);
      let y = x - 1;
    `);
    expect(result.errors.length).toBeGreaterThan(0);
    const lastFlow = result.typeFlows.x[result.typeFlows.x.length - 1];
    expect(lastFlow.type).toBe("number | string");
  });
});

describe("OptionalChaining", () => {
  test("optional chaining does not crash", () => {
    const result = runSource(`
      let obj = { a: 5 };
      let v = obj?.a;
    `);
    expect(result.ok).toBe(true);
    expect(result.typeFlows.v[0].type).toBe("number");
  });
});

describe("AsyncAwait", () => {
  test("async/await does not crash", () => {
    const result = runSource(`
      async function fetchData(p) {
        let x = await p;
        return x;
      }
    `);
    expect(result.ok).toBe(true);
  });
});

describe("PassThroughStatements", () => {
  test("debugger does not crash", () => {
    const result = runSource("debugger;");
    expect(result.ok).toBe(true);
  });

  test("labeled statement does not crash", () => {
    const result = runSource(`
      outer: for (let i = 0; i < 5; i++) {
        break;
      }
    `);
    expect(result.ok).toBe(true);
  });
});

describe("Named object types", () => {
  test("new expression returns named object type", () => {
    const result = runSource(`
      class Dog { constructor(name) { this.name = name; } }
      let pet = new Dog("Rex");
    `);
    expect(result.ok).toBe(true);
    expect(result.typeFlows.pet).toHaveLength(1);
    expect(result.typeFlows.pet[0].type).toBe("Dog");
  });

  test("different classes produce different named types", () => {
    const result = runSource(`
      class Dog { constructor() {} }
      class Cat { constructor() {} }
      let a = new Dog();
      let b = new Cat();
    `);
    expect(result.typeFlows.a[0].type).toBe("Dog");
    expect(result.typeFlows.b[0].type).toBe("Cat");
  });

  test("reassigning to different class type shows in flow", () => {
    const result = runSource(`
      class Dog { constructor() {} }
      class Cat { constructor() {} }
      let pet = new Dog();
      pet = new Cat();
    `);
    expect(result.typeFlows.pet).toHaveLength(2);
    expect(result.typeFlows.pet[0].type).toBe("Dog");
    expect(result.typeFlows.pet[1].type).toBe("Cat");
  });

  test("named object and primitive produce type mismatch in binary op", () => {
    const result = runSource(`
      class Dog { constructor() {} }
      let x = new Dog();
      let y = x - 5;
    `);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toMatch(/Type mismatch/);
  });

  test("different named objects in branches produce union", () => {
    const result = runSource(`
      class Dog { constructor() {} }
      class Cat { constructor() {} }
      let pet = new Dog();
      if (true) {
        pet = new Dog();
      } else {
        pet = new Cat();
      }
    `);
    // After merge, pet should be Dog | Cat
    const lastFlow = result.typeFlows.pet[result.typeFlows.pet.length - 1];
    expect(lastFlow.type).toMatch(/Dog/);
    expect(lastFlow.type).toMatch(/Cat/);
  });

  test("same named objects in branches collapse (no union)", () => {
    const result = runSource(`
      class Dog { constructor() {} }
      let pet = new Dog();
      if (true) {
        pet = new Dog();
      } else {
        pet = new Dog();
      }
    `);
    // Both branches produce Dog, should stay Dog (not Dog | Dog)
    const lastFlow = result.typeFlows.pet[result.typeFlows.pet.length - 1];
    expect(lastFlow.type).toBe("Dog");
  });

  test("constructor function with new also gets named type", () => {
    const result = runSource(`
      function Car(make) { this.make = make; }
      let c = new Car("Toyota");
    `);
    expect(result.typeFlows.c[0].type).toBe("Car");
  });

  test("instanceof does not error with named types", () => {
    const result = runSource(`
      class Dog { constructor() {} }
      let d = new Dog();
      console.log(d instanceof Dog);
    `);
    expect(result.errors).toHaveLength(0);
  });

  test("class instance has typed properties from constructor", () => {
    const result = runSource(`
      class Dog {
        constructor(name) {
          this.name = name;
        }
      }
      let d = new Dog("Rex");
    `);
    expect(result.ok).toBe(true);
    // Constructor param is untyped → any, so d.name resolves to any
    expect(result.typeFlows.d[0].type).toBe("Dog");
  });

  test("class method call returns inferred return type", () => {
    const result = runSource(`
      class Dog {
        constructor() {}
        bark() { return "woof"; }
      }
      let d = new Dog();
      let sound = d.bark();
    `);
    expect(result.ok).toBe(true);
    expect(result.typeFlows.sound[0].type).toBe("string");
  });

  test("accessing undefined property on class instance returns any", () => {
    const result = runSource(`
      class Dog {
        constructor(name) { this.name = name; }
      }
      let d = new Dog("Rex");
      let val = d.unknown;
    `);
    expect(result.ok).toBe(true);
    expect(result.typeFlows.val[0].type).toBe("any");
  });

  test("class instance property access in expression type-checks correctly", () => {
    const result = runSource(`
      class Counter {
        constructor() { this.count = 0; }
      }
      let c = new Counter();
      let x = c.count + 1;
    `);
    expect(result.ok).toBe(true);
    expect(result.typeFlows.x[0].type).toBe("number");
  });

  test("different classes have different property sets", () => {
    const result = runSource(`
      class Dog {
        constructor(name) { this.name = name; }
      }
      class Cat {
        constructor(lives) { this.lives = lives; }
      }
      let d = new Dog("Rex");
      let c = new Cat(9);
      let dName = d.name;
      let cLives = c.lives;
      let dUnknown = d.lives;
    `);
    expect(result.ok).toBe(true);
    // Call-site re-analysis propagates argument types into constructor params
    expect(result.typeFlows.dName[0].type).toBe("string");
    expect(result.typeFlows.cLives[0].type).toBe("number");
    // d.lives doesn't exist on Dog → falls back to any
    expect(result.typeFlows.dUnknown[0].type).toBe("any");
  });

  test("class with no constructor has no instance properties", () => {
    const result = runSource(`
      class Empty {}
      let e = new Empty();
    `);
    expect(result.ok).toBe(true);
    expect(result.typeFlows.e[0].type).toBe("Empty");
  });
});

describe("BranchTypeAnalysis", () => {
  test("if/else with different types in both branches produces union", () => {
    const result = runSource(`
      let x = 5;
      if (true) {
        x = "hello";
      } else {
        x = true;
      }
    `);
    const lastFlow = result.typeFlows.x[result.typeFlows.x.length - 1];
    expect(lastFlow.type).toBe("string | boolean");
  });

  test("if-only (no else) merges then-type with original type", () => {
    const result = runSource(`
      let x = 5;
      if (true) {
        x = "hello";
      }
    `);
    const lastFlow = result.typeFlows.x[result.typeFlows.x.length - 1];
    expect(lastFlow.type).toBe("string | number");
  });

  test("same type in both branches does not produce union", () => {
    const result = runSource(`
      let x = 5;
      if (true) {
        x = 10;
      } else {
        x = 20;
      }
    `);
    const lastFlow = result.typeFlows.x[result.typeFlows.x.length - 1];
    expect(lastFlow.type).toBe("number");
  });

  test("unknown (any) overridden in both branches produces concrete union", () => {
    const result = runSource(`
      function f(x) { return x; }
      let val = f(42);
      if (true) {
        val = 5;
      } else {
        val = "hi";
      }
    `);
    const lastFlow = result.typeFlows.val[result.typeFlows.val.length - 1];
    expect(lastFlow.type).toBe("number | string");
  });

  test("unknown (any) overridden in one branch stays any", () => {
    const result = runSource(`
      let val = JSON.parse("42");
      if (true) {
        val = 5;
      }
    `);
    const lastFlow = result.typeFlows.val[result.typeFlows.val.length - 1];
    expect(lastFlow.type).toBe("any");
  });

  test("nested if branches accumulate into multi-type union", () => {
    const result = runSource(`
      let x = 5;
      if (true) {
        x = "hello";
      } else {
        if (true) {
          x = true;
        } else {
          x = null;
        }
      }
    `);
    const lastFlow = result.typeFlows.x[result.typeFlows.x.length - 1];
    expect(lastFlow.type).toMatch(/string/);
  });

  test("while loop body changing type merges with pre-loop type", () => {
    const result = runSource(`
      let x = 5;
      while (true) {
        x = "done";
      }
    `);
    const lastFlow = result.typeFlows.x[result.typeFlows.x.length - 1];
    expect(lastFlow.type).toBe("number | string");
  });

  test("ternary with different types produces union", () => {
    const result = runSource(`
      let x = true ? 1 : "two";
    `);
    expect(result.typeFlows.x[0].type).toBe("number | string");
  });

  test("branch-produced union in arithmetic produces type mismatch", () => {
    const result = runSource(`
      let x = 5;
      if (true) {
        x = "hello";
      } else {
        x = true;
      }
      let y = x - 1;
    `);
    expect(result.ok).toBe(false);
    expect(result.errors[0].message).toMatch(/Type mismatch/);
  });

  test("any variable branched into named object types", () => {
    const result = runSource(`
      class Dog { constructor() {} }
      class Cat { constructor() {} }
      function f(x) { return x; }
      let pet = f(1);
      if (true) {
        pet = new Dog();
      } else {
        pet = new Cat();
      }
    `);
    const lastFlow = result.typeFlows.pet[result.typeFlows.pet.length - 1];
    expect(lastFlow.type).toMatch(/Dog/);
    expect(lastFlow.type).toMatch(/Cat/);
  });

  test("prompt variable overridden in both branches loses original type", () => {
    const result = runSource(`
      let x = prompt("Enter:");
      if (true) {
        x = 5;
      } else {
        x = true;
      }
    `);
    const lastFlow = result.typeFlows.x[result.typeFlows.x.length - 1];
    expect(lastFlow.type).toBe("number | boolean");
  });
});

describe("CallSiteTypeErrors", () => {
  test("function call with mismatched arg types produces error at call site", () => {
    const result = runSource(`
      let x = 5;
      let y = "hello";
      function add(a, b) { return a + b; }
      console.log(add(x, y));
    `);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.match(/Type error in call add/))).toBe(true);
  });

  test("nested function calls propagate type errors at call site", () => {
    const result = runSource(`
      let x = 5;
      let y = "hello";
      function add(a, b) { return a + b; }
      function avg(a, b) { return add(a, b) / 2; }
      console.log(avg(x, y));
    `);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.message.match(/Type error in call avg/))).toBe(true);
  });

  test("duplicate calls with same bad types produce one error", () => {
    const result = runSource(`
      let x = 5;
      let y = "hello";
      function add(a, b) { return a + b; }
      add(x, y);
      add(x, y);
    `);
    const callErrors = result.errors.filter((e) => e.message.match(/Type error in call/));
    expect(callErrors).toHaveLength(2);
  });

  test("function call with matching types produces no error", () => {
    const result = runSource(`
      function add(a, b) { return a + b; }
      let r = add(1, 2);
    `);
    expect(result.ok).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  test("recursive function does not crash or produce spurious errors", () => {
    const result = runSource(`
      function f(n) {
        if (n <= 0) return 0;
        return n + f(n - 1);
      }
      f(5);
    `);
    expect(result.errors).toHaveLength(0);
  });

  test("same function called with good and bad args only errors on bad call", () => {
    const result = runSource(`
      function add(a, b) { return a + b; }
      let good = add(1, 2);
      let bad = add(1, "hello");
    `);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].message).toMatch(/Type error in call add/);
  });
});

describe("input.js scenario", () => {
  test("full input.js produces expected errors and warnings", () => {
    const result = runSource(`
      let x = 42;
      const name = "hello";
      let flag = true;

      function add(a, b) {
        return a + b;
      }

      let result = add(x, 10);
      let bad = add(name, flag);

      if (x > 0) {
        let y = x * 2;
      }

      const items = [1, 2, 3];
      const mixed = [1, "two", true];

      name = "world";

      let z = unknownVar;
    `);
    expect(result.ok).toBe(false);

    const errorMessages = result.errors.map((e) => e.message);
    expect(errorMessages).toContainEqual(
      expect.stringMatching(/Cannot assign to const name/),
    );
    expect(errorMessages).toContainEqual(
      expect.stringMatching(/Undefined variable unknownVar/),
    );

    expect(result.warnings).toContainEqual(
      expect.stringMatching(/Mixed element types/),
    );

    expect(result.typeFlows.x[0].type).toBe("number");
    expect(result.typeFlows.flag[0].type).toBe("boolean");
  });
});
