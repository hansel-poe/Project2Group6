"""CLI entry point for JSTypeChecker.

TODO: Implement run_source() and main() to wire parsing and type checking together.
"""
import os
from dataclasses import fields, asdict
from ..parser.parse_to_ast import parse, JSSyntaxError
from ..libs.node import Node
from ..ast.program import Program


def dump_ast(node, indent=0):
    """Pretty-print an AST node tree."""
    prefix = "  " * indent
    if isinstance(node, (Program, Node)):
        class_name = type(node).__name__
        field_list = fields(node)
        if not field_list:
            return f"{prefix}{class_name}()"
        lines = [f"{prefix}{class_name}("]
        for f in field_list:
            val = getattr(node, f.name)
            if isinstance(val, (Program, Node)):
                lines.append(f"{prefix}  {f.name}:")
                lines.append(dump_ast(val, indent + 2))
            elif isinstance(val, list):
                lines.append(f"{prefix}  {f.name}: [")
                for item in val:
                    if isinstance(item, (Program, Node)):
                        lines.append(dump_ast(item, indent + 2))
                    elif isinstance(item, tuple):
                        key, v = item
                        lines.append(f"{prefix}    {key!r}:")
                        lines.append(dump_ast(v, indent + 3))
                    else:
                        lines.append(f"{prefix}    {item!r}")
                lines.append(f"{prefix}  ]")
            else:
                lines.append(f"{prefix}  {f.name}: {val!r}")
        lines.append(f"{prefix})")
        return "\n".join(lines)
    return f"{prefix}{node!r}"


def run_source(source: str) -> dict:
    """Parse and type-check JavaScript source code.

    Returns dict with keys: ast, errors, warnings, types, ok.
    """
    program = parse(source)

    # TODO: integrate TypeChecker once implemented
    return {
        "ast": program,
        "errors": [],
        "warnings": [],
        "types": {},
        "ok": True,
    }


def main():
    """Read input.js, call run_source(), print results."""
    input_path = os.path.join(os.path.dirname(__file__), "..", "..", "input.js")
    with open(input_path) as f:
        source = f.read()

    try:
        result = run_source(source)
        print("=== Parsed AST ===\n")
        print(dump_ast(result["ast"]))
    except JSSyntaxError as e:
        print("Syntax errors:")
        for err in e.errors:
            print(f"  {err}")


if __name__ == "__main__":
    main()
