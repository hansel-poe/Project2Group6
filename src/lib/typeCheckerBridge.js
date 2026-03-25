import {
  parse,
  JSSyntaxError,
} from "../../JSTypeChecker/src/parser/parse_to_ast.js";
import { TypeChecker } from "../../JSTypeChecker/src/ast/type_checker.js";

export { JSSyntaxError };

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
