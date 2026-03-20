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
u = [4, 25, undefined]
v = [4, 25, 9]
w = 2 //not an array (a.map) fails

function dotProduct(u, v){
			return a.map((x, i) => x * b[i]).reduce((m, n) => m + n)//D
}

console.log(dotProduct(u,v))//should output error in D
console.log(dotProduct(u,w))//should output error in D
```

**Case 3**: programs depending on user input

```js
x = prompt("Enter a value:")
let a = 10 //2

if (x > 10){ //3
    a = x + 1 //4
} else { //5
    a = x / 2 //6
}

y = a + 1 //7
```

**Case 4**: Loops and Recursion

```js
function exampleLoop() {
    let sum = 0;
    for (let i = 0; i < 5; i++) {
        if (i === 3) {
            // On the 4th iteration (i=3), try to add a string to a number
            try {
            sum += 5 + 'apple'; // Maybe output error/warning
            } catch (e) {
            console.log('Error on iteration ' + i + ': ' + e.message);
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
      sum += 5 + 'banana'; // Maybe output error/warning
    } catch (e) {
      console.log('Error on recursion ' + i + ': ' + e.message);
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
## Status of Implementation So Far:
Parsing and AST Construction (Completed):
We implemented a full JavaScript parser pipeline using Acorn to generate an ESTree AST and convert it into our own custom AST.
Our custom AST supports a wide range of JavaScript constructs, including:
- Variable declarations (let, const)
- Function declarations and arrow functions
- Control flow (if/else, loops)
- Expressions (binary, unary, ternary, function calls, member access)
- Arrays and objects
- We also include line number tracking for all nodes, which will support precise error reporting.

AST Infrastructure and Design (Completed):
- We designed a clean class hierarchy for AST nodes (expressions and statements).
- We implemented the visitor pattern, which enables modular traversal and analysis.
- This includes:
- A base Node class
- A Visitor class with structured visit methods
- Fully connected accept() methods for all AST nodes

Type System and Environment (Completed):

- We implemented a core type system (TypeInfo) supporting:
  - Primitive types (number, string, boolean, etc.)
  - Arrays, functions, and union types
- We built a TypeEnvironment to:
  - Track variable bindings across scopes
  - Handle nested scopes (via parent environments)
  - Enforce const assignment restrictions
- We also implemented:
  - AnalysisResult for storing errors, warnings, and inferred types
  - TypeCheckError for structured error reporting

Type Checker (Partially Completed):
- The TypeChecker class and full visitor interface are implemented.
- However, most visit methods are currently stubs and need to be filled in with analysis logic.
- Despite this, we have already:
  - Designed how type inference and error propagation will work
  - Defined how results will be collected and returned

Testing (Partially Completed):
- Parser tests are implemented and cover:
  - Variable declarations
  - Expressions
  - Functions and control flow
  - Syntax errors
  - Type checker tests and integration tests are scaffolded but not yet implemented

## Plans for Final User Study:
For the final user study, we plan to evaluate the tool using a fully functional implementation that includes both analysis and visualization components.
Our target participant will be:
- A developer with experience in JavaScript and preferably also TypeScript (or another statically typed language)

The goals of the study are to assess:
- How effectively the tool helps users identify type mismatches
- Whether the value flow graphs improve understanding of program behavior
- The usability and intuitiveness of the interface (especially compared to feedback from Check-in 3)

Based on feedback from Check-in 3, we will pay particular attention to:
- Improving clarity in how users interact with the graph and analysis results

## Planned Timeline for Remaining Days:

Given our current progress, the remaining work is more heavily focused on implementing core analysis logic and delivering a minimal but effective visualization, rather than broad feature expansion.

Highest priority is the Core Type Checker (Days 1-4):
- Implementing key visitor methods
  - visitBinaryExpr (type rules for operators like +, -, etc.)
  - visitIdentifier (lookup + undeclared variable errors)
  - visitVarDeclaration and visitAssignment (type binding + const checks)
- Basic error reporting
  - Type mismatches (e.g., string + boolean)
  - Assignment to const
  - Undeclared variables
 
Control flow and Functions (Days 5-6):
- visitIfStatement (merge types across branches using unions)
- visitFunctionDeclaration and visitCallExpr
- Basic return type tracking
- Add limited support for:
  - Arrays (detect mixed types)
  - Simple object property access

Integration + Testing (Day 7):
- Type checker unit tests
- Integration tests

Frontend stuffs (Fit between the days)
- Simple “value flow” representation or graph view

Final days
- User study
- Video

## Progress against the timeline planned for your team:

Achieved:
- Static analysis framework (AST + traversal)
- JavaScript parsing across major constructs
- Type system design (primitive, function, array, union types)

Partially Done:
- Type inference and mismatch detection
- Visitor implementations still in progress

Not yet started:
- Visualization (value flow graphs, highlighting)
