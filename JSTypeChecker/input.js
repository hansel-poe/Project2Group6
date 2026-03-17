let x = 42;
const name = "hello";
let flag = true;

function add(a, b) {
    return a + b;
}

let result = add(x, 10);
let bad = add(name, flag);  // Should report: string + boolean type error

if (x > 0) {
    let y = x * 2;
}

const items = [1, 2, 3];
const mixed = [1, "two", true];  // Should warn: mixed array types

name = "world";  // Should report: cannot assign to const

let z = unknownVar;  // Should report: undeclared variable
