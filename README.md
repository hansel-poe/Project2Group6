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


