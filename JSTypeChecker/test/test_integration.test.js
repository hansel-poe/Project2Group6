/**
 * End-to-end integration tests: JS source -> parse -> type check -> verify.
 */
import { describe, test, expect } from "@jest/globals";
import { runSource } from "../src/ui/main.js";

describe("BasicTypeInference", () => {
  test("variable declarations infer correct types", () => {
    const result = runSource(`
      let x = 42;
      const name = "hello";
      let flag = true;
    `);
    expect(result.ok).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.warnings).toHaveLength(0);
  });

  test("uninitialized let has no errors", () => {
    const result = runSource("let x;");
    expect(result.ok).toBe(true);
  });

  test("binary arithmetic on numbers is ok", () => {
    const result = runSource(`
      let a = 10;
      let b = a + 5;
      let c = a * 2;
      let d = a - 1;
      let e = a / 3;
    `);
    expect(result.ok).toBe(true);
    expect(result.warnings).toHaveLength(0);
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

  test("arithmetic on mixed types produces error", () => {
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
  test("function declaration and call works", () => {
    const result = runSource(`
      function add(a, b) {
        return a + b;
      }
      let result = add(1, 2);
    `);
    expect(result.ok).toBe(true);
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
  test("object destructuring infers property types", () => {
    const result = runSource(`
      let obj = { x: 5, y: "hello" };
      const { x, y } = obj;
    `);
    expect(result.ok).toBe(true);
  });

  test("object destructuring with rename", () => {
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

  test("do while merges types like while", () => {
    const result = runSource(`
      let x = 5;
      do {
        x = "done";
      } while (false);
      let y = x - 1;
    `);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe("OptionalChaining", () => {
  test("optional chaining does not crash", () => {
    const result = runSource(`
      let obj = { a: 5 };
      let v = obj?.a;
    `);
    expect(result.ok).toBe(true);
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
  });
});
