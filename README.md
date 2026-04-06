### Go to INSTRUCTIONS.md to see how to set up project

# Check-in 1

## Ideas so far:

We planned to make a type-checker tool for JavaScript which infers types of variables passed between methods and identifies possible type mismatch.  
This tool will give programmers insights to variable types as well as how a program behaves with respect to the variable types.

## Follow up tasks:

- Come up with a formal project proposal
  - Come up with possible use-case/ problem statements
- Sketch design of our project
- Create roadmaps and divide up tasks amongst group members

# Check-in 2 (Revised)

## A. Brief (1-3 sentence) Description of Proposed Program Analysis Tool:

We propose a static program analysis tool for JavaScript that highlights possible type mismatch in programs and displays “value flow” graphs for variables to show lines in the code where a variable’s value comes from. A piece of code contains a ‘type mismatch’ if it contains operations involving variables/values whose types are different from the expected types of the operation. The “value flow” graphs highlight possible locations where type-mismatch causing values might come from. Our Tool uses heuristics to handle dynamic inputs in the program.

## B. Intended User-Group:

- Developers working with complex JavaScript codebases
- Students learning how program behavior emerges from runtime execution
- Educators teaching JavaScript runtime behaviour

## C. What language will you target? What features will you aim to support (or not support)?

**JavaScript**  
Supported Features:

- Primitive values and objects
- Function definitions and function calls (including nested calls and recursion)
- Complex branching (if, else, nested branches)
- Dynamic user input (heuristically)

Not Supported / Limited Support:

- eval() or dynamic code execution (Our tool uses heuristics which may not be 100% accurate)
- Deep asynchronous/event loop behavior

## D.Which questions about program behaviour will users be able to answer with your tool?

- Which lines of code contain operations involving different types?
- Where in the program does implicit casting occur?
- Where does an object call a function it doesn’t have?
- Which lines of code or execution paths introduce inconsistent types in variables?
- How does a variable’s type evolve over time?

## E. Which of the three criteria does your project satisfy? Justify why the criterion is satisfied.

- Static program analysis
  - The tool analyzes JavaScript programs before runtime . It statically explores execution paths through function calls, recursion, and branching, collecting information about how variable types/values evolve to identify possible type-mismatch in programs. Because exploring all possible paths is infeasible with dynamic user inputs, the tool uses heuristics with early
    termination, providing probabilistic insights about program safety.

- Substantial Visualization Component
  - The tool will automatically visualize problematic areas in the program where type-mismatch might occur. Planned visualizations include:
    - Highlighting code lines where type mismatch occurs.
    - “Value flow” graphs of variables indicating how a variable’s value (and consequently its type) evolves.

# Check-in 3

## User Study

In a qualitative user study with a student JavaScript developer, the tool was tested for its usefulness in tracking variable changes and identifying type related issues within JavaScript code. The developer found the visual graph and type transition features helpful, particularly for spotting areas where type mismatches might occur. In JavaScript's dynamic environment, this was a useful way to catch potential issues early, without needing to fully adopt TypeScript. The developer also appreciated how the tool provided a clearer view of how values flowed through the code, which made it easier to identify and address potential bugs before they became runtime errors.

However, there were a few challenges. The developer noted that while the tool was helpful for catching issues, it took some time to fully understand how to use it, especially around the starting points and interacting with the graph. Once they became familiar with the interface, the tool was more intuitive, but the initial learning curve could be improved as we had to provide initial guidance. They also mentioned that for projects already using TypeScript, the tool might not offer as much value since TypeScript’s built-in type-checking already handles many of the issues the tool addresses. Overall, the developer felt the tool could be a useful bridge for JavaScript developers considering a transition to TypeScript.

## Examples

**Case 1**: Addition between two different types

```js
function add (x, y){
	return x + y//A
}

function avg(x, y){
	 res = add(x, y)/2//C
	 return res
}

add (10, 'some string') //should output an error in A
avg(12, 'three')// should output  error in A and C

a = 2 + 4
b = "5" + "6"
c = 5

int d;
if (prompt("Enter a number") > 0){//Depends on user input
	d = add(a,b) //output error
} else{
	d = add(a, c)//ok
}

let x; //uninitialized value defaults to undefined

console.log("My value": + x) // should output error
```

**Case 2**: Object accessing members that is not its property

```js
u = [4, 25, undefined];
v = [4, 25, 9];
w = 2; //not an array (a.map) fails

function dotProduct(u, v) {
  return a.map((x, i) => x * b[i]).reduce((m, n) => m + n); //D
}

console.log(dotProduct(u, v)); //should output error in D
console.log(dotProduct(u, w)); //should output error in D
```

**Case 3**: programs depending on user input

```js
x = prompt("Enter a value:");
let a = 10; //2

if (x > 10) {
  //3
  a = x + 1; //4
} else {
  //5
  a = x / 2; //6
}

y = a + 1; //7
```

**Case 4**: Loops and Recursion

```js
function exampleLoop() {
  let sum = 0;
  for (let i = 0; i < 5; i++) {
    if (i === 3) {
      // On the 4th iteration (i=3), try to add a string to a number
      try {
        sum += 5 + "apple"; // Maybe output error/warning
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
    // On the 4th recursion (i = 3), add a string to the sum
    try {
      sum += 5 + "banana"; // Maybe output error/warning
    } catch (e) {
      console.log("Error on recursion " + i + ": " + e.message);
    }
  } else {
    sum += i;
  }

  if (i < 4) {
    return recursiveSum(i + 1, sum); // Recursively call the function
  }
  return sum;
}
```

Example of value graphs:  
Using Case 3  
Line 7 should be flagged and the GUI should show “value flow” graph of a as such:

```mermaid
flowchart TD
    A["x = prompt(&quot;Enter a value:&quot;)"] --> B["if (x > 10){"]
    B --> C[a = x + 1]
    B --> D[a = x / 2]
    C --> E[y = a + 1]
    D --> E
```

# Check-in 4

### TA Feedback

1. **Union/subset types for variables across branches:** When a variable's type depends on control flow (e.g., `x` comes from `prompt()`, so it could be `string`), downstream variables like `y = x + 1` should track that their type is a subset of possible primitive types rather than collapsing to `any`. This improves precision and instead of reporting "unknown type," the tool can say "`y` is `number | string`" depending on the branch taken.
   - **How we'll incorporate this:** Extend `TypeInfo` to support union types (already have `unionTypes` field in the data model). When visiting `if/else` branches, merge the types from each branch into a union for variables that are assigned in both paths. This directly improves the accuracy of the type checker for programs like Case 3 from Check-in 3.

2. **Collapsible visualization for loops:** Abstract `while` and `for` loops into a single block in the value flow graph. When the user clicks on the block, it expands to show the loop body details. This helps with presenting both pessimistic analysis (assume all iterations) and optimistic analysis (assume typical path) without overwhelming the user.
   - **How we'll incorporate this:** When building the value flow graph visualization, represent loop constructs as collapsible nodes. The collapsed view shows the loop as one block with a summary of type changes; the expanded view shows per-iteration detail. This also addresses the learning curve feedback from Check-in 3's user study — reducing visual complexity by default.

### Completed

- **Parser (Acorn integration):** Replaced the ANTLR grammar and Python-based `ASTBuildingVisitor` with an Acorn-based parser (`parse_to_ast.js`) that converts ESTree AST nodes into our custom AST. Handles all supported JavaScript constructs: variable declarations, function declarations, if/else, while, for, return, expressions, arrow functions, arrays, objects, and ternary expressions.
- **AST node classes:** All 15 expression nodes and 8 statement nodes ported to JavaScript ES module classes (`expressions.js`, `statements.js`), plus the `Program` root node.
- **Type system infrastructure:** `TypeInfo`, `TypeEnvironment` (scoped symbol table with parent chain), `TypeCheckError`, and `AnalysisResult` fully implemented in `program.js`. Singleton type constants for `number`, `string`, `boolean`, `null`, `undefined`, `any`, and `void`.
- **TypeChecker visitor:** All 24 visitor methods implemented in `type_checker.js`:
  - **Statements:** `visitProgram`, `visitVarDeclaration`, `visitAssignment`, `visitFunctionDeclaration`, `visitReturnStatement`, `visitIfStatement`, `visitWhileStatement`, `visitForStatement`, `visitExpressionStatement`
  - **Expressions:** `visitBinaryExpr` (arithmetic type checking, mixed-type warnings for `+`, comparison/logical operators), `visitUnaryExpr`, `visitCallExpr` (function return type resolution), `visitMemberExpr` (object property lookup), `visitIdentifier` (undefined variable detection), all literal visitors, `visitArrayLiteral` (mixed element type warnings), `visitObjectLiteral`, `visitArrowFunction`, `visitTernaryExpr`, `visitTypeofExpr`
- **Scoping:** Block scoping via `TypeEnvironment.childScope()` for if/else, while, for, and function bodies. Const reassignment detection.
- **CLI entry point:** `main.js` reads `input.js`, parses it, and prints a pretty-printed AST tree.
- **Test suite:**:
  - 14 parser tests (variable declarations, expressions, statements, syntax errors)
  - 10 type checker tests (binary expressions, variable declarations, assignments, scoping)
  - Integration and function type checking test stubs in place

### Not Yet Implemented

- **Visualization component:** Code line highlighting and "value flow" graphs (planned for Check-in 5).
- **Integration tests:** Stub test file exists but no end-to-end tests yet.
- **Advanced function analysis:** Function parameter type inference based on call-site arguments (currently parameters default to `any`).

## Plans for Final User Study

We plan to conduct the final user study with 2-3 JavaScript developers (mix of students and working developers) in the last week before the final submission. The study will:

1. Give participants 2-3 JavaScript code snippets containing intentional type mismatches (similar to the examples from Check-in 3).
2. Ask them to use the tool to identify the type errors and review the visualization output.
3. Collect feedback on: accuracy of reported errors/warnings, usefulness of visualizations, clarity of error messages, and overall usability.
4. Compare their experience with the Check-in 3 user study feedback to measure improvement — specifically whether the learning curve issue has been addressed.

The goals of the study are to assess:

- How effectively the tool helps users identify type mismatches
- Whether the value flow graphs improve understanding of program behavior
- The usability and intuitiveness of the interface (especially compared to feedback from Check-in 3)

## Planned Timeline for Remaining Days

| Date         | Task                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Mar 20–23    | Implement visualization component (code line highlighting + value flow graphs with collapsible loop blocks per TA feedback)     |
| Mar 24–26    | Implement union types for branch-dependent variables (TA feedback); integration tests; refine function parameter type inference |
| Mar 27–29    | Conduct final user study with 2-3 participants                                                                                  |
| Mar 30–Apr 1 | Incorporate user study feedback; polish error messages and output — **target: nearly complete version**                         |
| Apr 2        | Last TA meeting — get final feedback                                                                                            |
| Apr 2–6      | Final improvements based on TA feedback, bug fixes, cleanup                                                                     |
| Apr 7        | **Submission deadline**                                                                                                         |

## Progress Against Planned Timeline

**Check-in 2 goals for Check-in 4 were:**

- Have a working parser and AST representation **Done.**
- Have the type checker scaffolding in place **Done and exceeded.**
- Have initial test coverage **Done.**

**Revision to Check-in 5 goals:**

- Original plan included the visualization component as part of Check-in 4. This has been deferred to Check-in 5 to prioritize getting the type-checking logic correct and fully tested first.
- Check-in 5 will now include: visualization (code highlighting + value flow graphs with collapsible loop blocks), union types for branch-dependent variables, integration tests, advanced function parameter type inference, and final user study results.

# Check-in 5

We’re currently finalizing the details for our last user study, which is scheduled to be completed by Monday. Since it hasn’t been conducted yet, we don’t have new feedback at this point, but we plan to use the results to make any final adjustments if needed. For the video, we expect to have a script ready by Tuesday or Wednesday, and we’ve planned to finish recording by next Friday in time for submission. Overall, we’re staying on track with our timeline from Check-in 2, having completed most of our core features and shifting focus now to testing, polishing, and preparing deliverables.


### User Study Results
Three users were selected based on convenience, with the only requirement being familiar with JavaScript or TypeScript. The users were asked to work through program examples focused on debugging interesting type conversions (ie. adding a String and Integer). Observations were made, and a short, unstructured interview was conducted to gather feedback after the users debugged the examples.

From the observations and user feedback, several issues were identified. First, error messages were difficult to spot in the UI, and despite being informative, they were not clear enough. For example, the root cause of an error might state something like "sum was set to number at line 2," rather than explicitly describing the type transition issue (e.g., "a string was converted into a number"). Users also still needed to traverse through the code to track when variables change types, which caused some confusion, especially in the absence of instructions.

There were also minor bugs, such as errors being incorrectly mapped to the wrong lines in the code. On a more positive note, the UI itself was well received, and the ability to click on line errors to navigate directly to the relevant global variable type flow was seen as a useful feature.

# Video Link

https://drive.google.com/file/d/1FaYjAOKuHKGaRqPMhqR2xHQzkZxf5N08/view?usp=sharing
