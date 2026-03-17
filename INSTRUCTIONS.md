# JSTypeChecker — How to Run

## Prerequisites

- Python 3.10+
- ANTLR4 tools and runtime

## Setup

1. Create and activate a virtual environment:

   ```bash
   python3 -m venv venv
   source venv/bin/activate
   ```

2. Install dependencies:

   ```bash
   pip install antlr4-python3-runtime==4.13.2 antlr4-tools
   ```

> **Note:** Always activate the venv (`source venv/bin/activate`) before running the program or tests.

## Generating the Parser

If you modify the grammar file (`JSTypeChecker/JSTypeChecker.g4`), regenerate the parser:

```bash
antlr4 -Dlanguage=Python3 JSTypeChecker/JSTypeChecker.g4 -o JSTypeChecker/gen -visitor -no-listener
```

## Running the Program

From the project root:

```bash
python3 -m JSTypeChecker.src.ui.main
```

This reads `JSTypeChecker/input.js` and runs the type checker against it.

## Running Tests

Run all tests:

```bash
python3 -m unittest discover -s JSTypeChecker/test -v
```

Run only parser tests:

```bash
python3 -m unittest JSTypeChecker.test.parser.test_parser -v
```

Run only type checker tests:

```bash
python3 -m unittest JSTypeChecker.test.ast_tests.test_type_checker -v
```

Run only integration tests:

```bash
python3 -m unittest JSTypeChecker.test.test_integration -v
```
