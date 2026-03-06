# Check-in 1  
## Ideas so far:  
We planned to make a type-checker tool for JavaScript which infers types of variables passed between methods and identifies possible type mismatch.  
This tool will give programmers insights to variable types as well as how a program behaves with respect to the variable types.

## Follow up tasks:
- Come up with a formal project proposal
  - Come up with possible use-case/ problem statements 
- Sketch design of our project
- Create roadmaps and divide up tasks amongst group members


# Check-in 2
## A. Brief Description:
We propose a dynamic program analysis tool for JavaScript that explores program execution paths and determines whether a program is likely “safe.” The tool runs the program while exploring different execution paths (including recursion and branching) and analyzes variable usage and function interactions. Because JavaScript programs can be highly dynamic, the tool uses heuristics and randomized exploration with early termination, meaning it cannot guarantee 100% accuracy but can highlight potentially unsafe behavior.

## B. Intended User-Group:
- Developers working with complex JavaScript codebases
- Developers debugging functions with complicated branching or recursion
- Students learning how program behavior emerges from runtime execution
- Educators teaching JavaScript runtime behaviour
  
## C. Targeted Language and Supported Features:
- Javascript will be targetted
- Supported Features
  - Function definitions and function calls
  - Nested function calls
  - Recursion
  - Complex branching within functions (if, else, nested branches)
  - Objects passed as function arguments
  - Objects returned from functions
  - Programs where variables are explicitly assigned
- Not Supported / Limited Support
  - eval() or dynamic code execution
  - Dynamic prototype mutation
  - Deep asynchronous/event loop behavior
  - Programs where variables are implicitly introduced without explicit assignment

## D. Questions about program behaviour that users will be able to answer the tool:
- Is this program safe under the explored executions?
- Which functions or branches lead to unsafe or inconsistent behavior?
- What execution paths cause problematic states?
- Where do complex function interactions (including recursion) introduce risk?
- Which parts of the code appear most fragile or unpredictable?

## E. Satisfied Project Criteria:
- Dynamic program analysis
  - The tool executes JavaScript programs and observes runtime behavior rather than relying solely on static code inspection. It dynamically explores execution paths through function calls, recursion, and branching, collecting runtime information about how variables and   - objects behave. Because exploring all possible paths is infeasible, the tool uses randomized search and heuristics with early termination, providing probabilistic insights about program safety.
  - Substantial Visualization Component
  - The tool will automatically visualize problematic areas in the program without requiring manual user input. Planned visualizations include:
  - Execution path graphs showing explored branches and function calls
  - Highlighting of unsafe paths discovered during execution
- Visual indicators of risky code structures, such as deep recursion or highly branching functions
  - Annotated code views showing where unsafe behavior occurs
  - These visualizations help users quickly identify bad or fragile code patterns and understand how execution paths lead to problematic behavior.

