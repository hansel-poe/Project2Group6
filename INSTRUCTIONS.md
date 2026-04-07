# JSTypeChecker — How to Run

## Prerequisites

- Node.js 18+

## Setup

Install dependencies:

```bash
npm install
```

For Windows:

```bash
npm install -g win-node-env
```

## Running the Web UI (Visualization)

Start the development server:

```bash
npm run dev
```

Open the URL shown in the terminal (default: `http://localhost:5173`). The UI has three panels:

- **Left — Code Editor**: Write or paste JavaScript. Errors and warnings appear as inline squiggly underlines.
- **Right — Type Flow Graph**: Select a global variable from the dropdown to see how its type evolves. Branches fork into separate columns and merge at union points. Loop blocks are collapsible (click to expand/collapse).
- **Bottom — Results Panel**: Lists all type errors and warnings. Click any entry to jump to that line in the editor.

Use the **Load example...** dropdown in the toolbar to try built-in example cases.

## Running the CLI

To run the type checker from the command line against `JSTypeChecker/input.js`:

```bash
npm start
```

## Running Tests

Run all tests (91 tests across parser, type checker, and integration):

```bash
npm test
```

## Building for Production

```bash
npm run build
```

Output is written to `dist/`.

## Known Limitations

- Function parameter types default to `any` (no call-site inference)
- Only global variables are tracked in the type flow graph (function-local variables are not shown)
- `eval()` and dynamic code execution are not analyzed
- Deep async/event loop behavior is not modeled
- Loop analysis is pessimistic (assumes the loop body may execute zero or more times)
- No temporal dead zone (TDZ) enforcement for `let`/`const`
- Object property types are not refined by later assignments (e.g., `obj.x = 5` does not update the object's type)
- Promise handling is not fully covered. The type flow graph does not track promise resolution or rejection states, and their effects on the types are not modeled.
