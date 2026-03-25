import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, JSSyntaxError } from "../parser/parse_to_ast.js";
import { TypeChecker } from "../ast/type_checker.js";
import { Node } from "../libs/node.js";
import { Program } from "../ast/program.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Pretty-print an AST node tree.
 */
export function dumpAst(node, indent = 0) {
  const prefix = "  ".repeat(indent);

  if (node instanceof Program || node instanceof Node) {
    const className = node.constructor.name;
    const keys = Object.keys(node);
    if (keys.length === 0) {
      return `${prefix}${className}()`;
    }
    const lines = [`${prefix}${className}(`];
    for (const key of keys) {
      const val = node[key];
      if (val instanceof Program || val instanceof Node) {
        lines.push(`${prefix}  ${key}:`);
        lines.push(dumpAst(val, indent + 2));
      } else if (Array.isArray(val)) {
        lines.push(`${prefix}  ${key}: [`);
        for (const item of val) {
          if (item instanceof Program || item instanceof Node) {
            lines.push(dumpAst(item, indent + 2));
          } else if (Array.isArray(item) && item.length === 2) {
            // Tuple-like [key, value] from ObjectLiteral properties
            lines.push(`${prefix}    '${item[0]}':`);
            lines.push(dumpAst(item[1], indent + 3));
          } else {
            lines.push(`${prefix}    ${JSON.stringify(item)}`);
          }
        }
        lines.push(`${prefix}  ]`);
      } else {
        lines.push(`${prefix}  ${key}: ${JSON.stringify(val)}`);
      }
    }
    lines.push(`${prefix})`);
    return lines.join("\n");
  }
  return `${prefix}${JSON.stringify(node)}`;
}

/**
 * Parse and type-check JavaScript source code.
 * Returns object with keys: ast, errors, warnings, types, ok.
 */
export function runSource(source) {
  const program = parse(source);
  const checker = new TypeChecker();
  const result = checker.check(program);

  return {
    ast: program,
    errors: result.errors,
    warnings: result.warnings,
    types: result.typeMap,
    typeFlows: result.typeFlows,
    ok: result.ok,
  };
}

/**
 * Read input.js, call runSource(), print results.
 */
export function main() {
  const inputPath = join(__dirname, "..", "..", "input.js");
  const source = readFileSync(inputPath, "utf-8");

  try {
    const result = runSource(source);

    console.log("=== Parsed AST ===\n");
    console.log(dumpAst(result.ast));

    console.log("\n=== Type Check Results ===\n");

    if (result.errors.length > 0) {
      console.log("Errors:");
      for (const err of result.errors) {
        console.log(`  ${err}`);
      }
    }

    if (result.warnings.length > 0) {
      console.log("Warnings:");
      for (const warn of result.warnings) {
        console.log(`  ${warn}`);
      }
    }

    if (result.ok && result.warnings.length === 0) {
      console.log("No type errors or warnings found.");
    }

    if (Object.keys(result.typeFlows).length > 0) {
      console.log("\n=== TypeFlow Graphs (global variables) ===\n");
      for (const [name, flows] of Object.entries(result.typeFlows)) {
        console.log(`  ${name}:`);
        for (const { line, type } of flows) {
          console.log(`    line ${line} → ${type}`);
        }
      }
    }
  } catch (e) {
    if (e instanceof JSSyntaxError) {
      console.log("Syntax errors:");
      for (const err of e.errors) {
        console.log(`  ${err}`);
      }
    } else {
      throw e;
    }
  }
}

// Only run when executed directly (not when imported)
const isMain =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  main();
}
