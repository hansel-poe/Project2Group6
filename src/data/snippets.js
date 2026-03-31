export const snippets = [
  {
    name: "Case 1: Type mismatch in addition",
    code: `function add(x, y) {
  return x + y;
}

function avg(x, y) {
  let res = add(x, y) / 2;
  return res;
}

add(10, "some string");
avg(12, "three");

let a = 2 + 4;
let b = "5" + "6";
let c = 5;
`,
  },
  {
    name: "Case 2: Object member access",
    code: `let u = [4, 25, 9];
let v = [4, 25, 9];
let w = 2;

function dotProduct(a, b) {
  return a + b;
}

console.log(dotProduct(u, v));
console.log(dotProduct(u, w));
`,
  },
  {
    name: "Case 3: User input & branches",
    code: `let x = prompt("Enter a value:");
let a = 10;

if (x > 10) {
  a = x + 1;
} else {
  a = x / 2;
}

let y = a + 1;
`,
  },
  {
    name: "Case 4: Loops and type evolution",
    code: `let sum = 0;
let label = "total";

for (let i = 0; i < 5; i++) {
  if (label === "total") {
    sum = "cow"
  } else {
    sum = sum + i;
  }
}

if (sum > 10) {
  label = sum;
} else {
  label = "small";
}

let result = label + " items";
`,
  },
  {
    name: "Case 5: Only y",
    code: `x = prompt("Enter a value:")	
let a = 10 

if (x > 10){ 
    a = x + 1 
} else {
    a = x / 2
}

y = a + 1`,
  },
  {
    name: "Case 6: Classes & instanceof",
    code: `let a = 5;
a = 7;
a = undefined;
a = "Hello";

function Car(make, model, year) {
  this.make = make;
  this.model = model;
  this.year = year;
}

let b = new Car("Nissan", "300ZX", 1992);
let c = {
  make: "Some make",
  model: "Some model",
  year: 2000
};

console.log(b instanceof Car);
console.log(c instanceof Car);

console.log(typeof b);
console.log(typeof c);

b["hp"] = 300;
console.log(b instanceof Car);

class Color {
  constructor(r, g, b) {
    this.values = [r, g, b];
  }
}

b = new Color(255, 0, 0);
console.log(b instanceof Color);
console.log(typeof b);
`,
  },
  {
    name: "Case 7: Loops & recursion",
    code: `function exampleLoop() {
  sum = 0;
  for (let i = 0; i < 5; i++) {
    if (i === 3) {
      try {
        sum += 5 + "apple";
      } catch (e) {
        console.log("Error on iteration " + i + ": " + e.message);
      }
    } else {
      sum += i;
    }
  }
}

function recursiveSum(i = 0, sum = 0) {
  if (i === 3) {
    try {
      sum += 5 + "banana";
    } catch (e) {
      console.log("Error on recursion " + i + ": " + e.message);
    }
  } else {
    sum += i;
  }

  if (i < 4) {
    return recursiveSum(i + 1, sum);
  }
  return sum;
}
`,
  },
  {
    name: "Case 8: Function return paths",
    code: `function classify(score) {
  if (score >= 90) {
    return "A";
  }
  if (score >= 60) {
    return "pass";
  }
  return -1;
}

let grade = classify(85);
let label = "Grade: " + grade;
`,
  },
  {
    name: "Case 9: Branch analysis with unknown types",
    code: `function fetchValue(x) {
  return x;
}

let val = fetchValue(42);

if (val > 10) {
  val = "high";
} else {
  val = false;
}

let result = val + 1;
`,
  },
  {
    name: "Case 10: Nested loops & nested branches",
    code: `let x = 0;

for (let i = 0; i < 3; i++) {
  for (let j = 0; j < 2; j++) {
    if (i === 0) {
      if (j === 0) {
        x = "origin";
      } else {
        x = true;
      }
    } else {
      x = i + j;
    }
  }
}

let result = x + 1;
`,
  },
];
